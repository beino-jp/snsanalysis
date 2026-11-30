import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers';
import { withDatabaseUrl } from '../src/server/db';
import { runLiveStage, stopLive,liveCheckpoint } from '../src/server/live/pipeline';
import {reportLiveFailure,recordLiveFailure} from '../src/server/live/failure';
import {liveAudienceCount} from '../src/server/live/workflow-count';
interface Env {HYPERDRIVE:{connectionString:string}}
export class LiveAnalysisWorkflow extends WorkflowEntrypoint<Env,{id:string}>{
  async run(event:WorkflowEvent<{id:string}>,step:WorkflowStep){
    const id=event.payload.id;
    if(!/^[0-9a-f-]{36}$/.test(id))throw Error('INVALID_JOB_ID');
    const db=<T>(fn:()=>Promise<T>)=>withDatabaseUrl(this.env.HYPERDRIVE.connectionString,fn);
    try{
      const runStage=async(stage:'acquire'|'profiles'|'finish'|number)=>{
        await step.do(`live-${stage}`,{retries:{limit:0,delay:'1 second'},timeout:stage==='acquire'||stage==='profiles'?'15 minutes':'5 minutes'},async()=>{
          try{await db(()=>runLiveStage(id,stage));}
          catch(error){reportLiveFailure(id,String(stage),error);await db(()=>recordLiveFailure(id,String(stage),error)).catch(()=>{});throw Error('LIVE_STAGE_FAILED');}
          return {saved:true};
        });
      };
      await runStage('acquire');await runStage('profiles');
      const count=await step.do('live-audience-count',{retries:{limit:0,delay:'1 second'},timeout:'1 minute'},async()=>{
        const row=await db(()=>liveCheckpoint(id));
        return liveAudienceCount(row as {status:string;checkpoint?:{scopeMode?:unknown;names?:unknown}}); // Only the count enters Workflow storage.
      });
      for(let index=0;index<count;index++)await runStage(index);
      await runStage('finish');
      return {status:'completed'};
    }catch{
      await db(()=>stopLive(id));
      throw Error('LIVE_ANALYSIS_STOPPED');
    }
  }
}
