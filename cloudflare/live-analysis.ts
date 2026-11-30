import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers';
import { withDatabaseUrl } from '../src/server/db';
import { runLiveStage, stopLive,liveCheckpoint } from '../src/server/live/pipeline';
import {reportLiveFailure,recordLiveFailure} from '../src/server/live/failure';
import {orchestrateLive,cachedExecutionMode} from '../src/server/live/orchestrate';
import type {LiveStage} from '../src/server/live/profile-plan';
import {liveAudienceCount} from '../src/server/live/workflow-count';
interface Env {HYPERDRIVE:{connectionString:string}}
export class LiveAnalysisWorkflow extends WorkflowEntrypoint<Env,{id:string}>{
  async run(event:WorkflowEvent<{id:string}>,step:WorkflowStep){
    const id=event.payload.id;
    if(!/^[0-9a-f-]{36}$/.test(id))throw Error('INVALID_JOB_ID');
    const db=<T>(fn:()=>Promise<T>)=>withDatabaseUrl(this.env.HYPERDRIVE.connectionString,fn);
    try{
      const v2=await cachedExecutionMode(step,()=>db(async()=> (await liveCheckpoint(id)).checkpoint?.executionVersion===2));
      return await orchestrateLive(step,v2,async(stage:LiveStage)=>{
        try{await db(()=>runLiveStage(id,stage));}
        catch(error){reportLiveFailure(id,String(stage),error);await db(()=>recordLiveFailure(id,String(stage),error)).catch(()=>{});throw Error('LIVE_STAGE_FAILED');}
      },async()=>liveAudienceCount(await db(()=>liveCheckpoint(id)) as {status:string;checkpoint?:{scopeMode?:unknown;names?:unknown}}));
    }catch{
      await db(()=>stopLive(id));
      throw Error('LIVE_ANALYSIS_STOPPED');
    }
  }
}
