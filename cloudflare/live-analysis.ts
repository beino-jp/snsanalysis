import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers';
import { withDatabaseUrl } from '../src/server/db';
import { runLiveStage, stopLive } from '../src/server/live/pipeline';
import {reportLiveFailure} from '../src/server/live/failure';
import {MAX_ENGAGEMENT_PEOPLE} from '../src/server/live/engagement-plan';
interface Env {HYPERDRIVE:{connectionString:string}}
export class LiveAnalysisWorkflow extends WorkflowEntrypoint<Env,{id:string}>{
  async run(event:WorkflowEvent<{id:string}>,step:WorkflowStep){
    const id=event.payload.id;
    if(!/^[0-9a-f-]{36}$/.test(id))throw Error('INVALID_JOB_ID');
    const db=<T>(fn:()=>Promise<T>)=>withDatabaseUrl(this.env.HYPERDRIVE.connectionString,fn);
    try{
      for(const stage of ['acquire','profiles',...Array.from({length:MAX_ENGAGEMENT_PEOPLE},(_,i)=>i),'finish'] as const){
        // Acquisition now contains three separately capped provider runs; allow their I/O to finish.
        await step.do(`live-${stage}`,{retries:{limit:0,delay:'1 second'},timeout:stage==='acquire'?'15 minutes':'5 minutes'},async()=>{
          try{await db(()=>runLiveStage(id,stage));}
          catch(error){reportLiveFailure(id,String(stage),error);throw Error('LIVE_STAGE_FAILED');}
          return {saved:true}; // No profile text, usernames, or response bodies in Workflow state.
        });
      }
      return {status:'completed'};
    }catch{
      await db(()=>stopLive(id));
      throw Error('LIVE_ANALYSIS_STOPPED');
    }
  }
}
