import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers';
import { withDatabaseUrl } from '../src/server/db';
import {reportLiveFailure,recordLiveFailure,recordWorkflowFailure} from '../src/server/live/failure';
import {orchestrateLive,orchestrateRemaining,orchestrateProfiles,cachedExecutionMode} from '../src/server/live/orchestrate';
import type {LiveStage} from '../src/server/live/profile-plan';
import {durableStep} from '../src/server/live/workflow-failure';
import {liveAudienceCount,remainingRange,profileQuotaRange} from '../src/server/live/workflow-count';
interface Env {HYPERDRIVE:{connectionString:string}}
export class LiveAnalysisWorkflow extends WorkflowEntrypoint<Env,{id:string;mode?:'remaining'|'profiles'|'likes';startIndex?:number;startBatch?:number}>{
  async run(event:WorkflowEvent<{id:string;mode?:'remaining'|'profiles'|'likes';startIndex?:number;startBatch?:number}>,step:WorkflowStep){
    const id=event.payload.id;
    if(!/^[0-9a-f-]{36}$/.test(id))throw Error('INVALID_JOB_ID');
    // AI/tokenizer initialization belongs to an invocation, not Worker startup.
    const {finishCancellation,LiveCancellation}=await import('../src/server/live/cancel');
    const {runLiveStage,stopLive,liveCheckpoint}=await import('../src/server/live/pipeline');
    const db=<T>(fn:()=>Promise<T>)=>withDatabaseUrl(this.env.HYPERDRIVE.connectionString,fn);
    try{
      const run=async(stage:LiveStage)=>{
        try{
          await db(()=>runLiveStage(id,stage));
          if(stage==='finish') await db(()=>finishCancellation(id));
        }
        catch(error){if(error instanceof LiveCancellation)throw error;reportLiveFailure(id,String(stage),error);await db(()=>recordLiveFailure(id,String(stage),error)).catch(()=>{});throw Error('LIVE_STAGE_FAILED');}
      };
      if(event.payload.mode==='remaining'){
        const range=await durableStep(step,'live-remaining-range',{retries:{limit:0,delay:'1 second'},timeout:'1 minute'},()=>db(async()=>remainingRange(await liveCheckpoint(id),event.payload.startIndex!)));
        return await orchestrateRemaining(step,run,range);
      }
      if(event.payload.mode==='profiles'){
        const range=await durableStep(step,'live-profile-quota-range',{retries:{limit:0,delay:'1 second'},timeout:'1 minute'},()=>db(async()=>profileQuotaRange(await liveCheckpoint(id),event.payload.startBatch!)));
        return await orchestrateProfiles(step,run,range);
      }
      if(event.payload.mode==='likes')return await orchestrateLive(step,true,run,async()=>liveAudienceCount(await db(()=>liveCheckpoint(id)) as {status:string;checkpoint?:{scopeMode?:unknown;names?:unknown}}),'acquire-likes-retry');
      const v2=await cachedExecutionMode(step,()=>db(async()=> (await liveCheckpoint(id)).checkpoint?.executionVersion===2));
      return await orchestrateLive(step,v2,run,async()=>liveAudienceCount(await db(()=>liveCheckpoint(id)) as {status:string;checkpoint?:{scopeMode?:unknown;names?:unknown}}));
    }catch(error){
      if(await db(()=>finishCancellation(id)))return;
      await db(()=>recordWorkflowFailure(id,error)).catch(()=>{});
      await db(()=>stopLive(id));
      throw Error('LIVE_ANALYSIS_STOPPED');
    }
  }
}
