import {durableStep} from './workflow-failure';
import {profileBatchCount,type LiveStage} from './profile-plan';
// Settlement clears the checkpoint. Keep the initial mode in durable storage so
// a replay after settlement follows the same steps without rereading that mode.
export async function cachedExecutionMode(step:{do<T>(name:string,options:any,fn:()=>Promise<T>):Promise<T>},read:()=>Promise<boolean>){return step.do('live-execution-mode',{retries:{limit:0,delay:'1 second'},timeout:'1 minute'},read);}
// Only small numeric/status results enter Workflow storage. Paid-unit intent and
// personal data remain in PostgreSQL, including within a two-person AI step.
export async function orchestrateLive(step:{do<T>(name:string,options:any,fn:()=>Promise<T>):Promise<T>},v2:boolean,run:(stage:LiveStage)=>Promise<void>,count:()=>Promise<number>,first:'acquire'|'acquire-likes-retry'='acquire'){
 const execute=async(stage:LiveStage)=>{await durableStep(step,`live-${stage}`,{retries:{limit:0,delay:'1 second'},timeout:stage==='acquire'||stage==='acquire-likes-retry'||stage==='profiles'||(typeof stage==='string'&&stage.startsWith('profile-batch-'))?'15 minutes':'5 minutes'},async()=>{await run(stage);return {saved:true};});};
 await execute(first);
 if(!v2)await execute('profiles');
 const people=await durableStep(step,'live-audience-count',{retries:{limit:0,delay:'1 second'},timeout:'1 minute'},count);
 if(v2){
  await execute('profile-setup');
  for(let batch=0;batch<profileBatchCount(people);batch++)await execute(`profile-batch-${batch}`);
  await execute('profile-finish');
 }
 for(let index=0;index<people;index+=2)await durableStep(step,`live-audience-${index}`,{retries:{limit:0,delay:'1 second'},timeout:'5 minutes'},async()=>{await run(index);if(index+1<people)await run(index+1);return {saved:true};});
 await execute('finish');
 return {status:'completed'};
}

// This path never replays completed acquisition, profile or audience stages.
export async function orchestrateRemaining(step:{do<T>(name:string,options:any,fn:()=>Promise<T>):Promise<T>},run:(stage:LiveStage)=>Promise<void>,range:{startIndex:number;people:number}){
 if(!Number.isInteger(range.startIndex)||!Number.isInteger(range.people)||range.startIndex<0||range.startIndex>=range.people||range.people>1020)throw Error('WORKFLOW_RANGE_INVALID');
 for(let i=range.startIndex;i<range.people;i++)await durableStep(step,`live-remaining-${i}`,{retries:{limit:0,delay:'1 second'},timeout:'5 minutes'},async()=>{await run(i);return {saved:true};});
 await durableStep(step,'live-remaining-finish',{retries:{limit:0,delay:'1 second'},timeout:'5 minutes'},async()=>{await run('finish');return {saved:true};});
 return {status:'completed'};
}
export async function orchestrateProfiles(step:{do<T>(name:string,options:any,fn:()=>Promise<T>):Promise<T>},run:(stage:LiveStage)=>Promise<void>,range:{startBatch:number;people:number}){
 if(!Number.isInteger(range.startBatch)||range.startBatch<0||range.startBatch>=profileBatchCount(range.people))throw Error('WORKFLOW_RANGE_INVALID');
 const execute=async(stage:LiveStage)=>durableStep(step,`live-quota-${stage}`,{retries:{limit:0,delay:'1 second'},timeout:typeof stage==='string'&&stage.startsWith('profile-batch-')?'15 minutes':'5 minutes'},async()=>{await run(stage);return {saved:true};});
 for(let batch=range.startBatch;batch<profileBatchCount(range.people);batch++)await execute(`profile-batch-${batch}`);
 await execute('profile-finish');
 for(let index=0;index<range.people;index+=2)await durableStep(step,`live-quota-audience-${index}`,{retries:{limit:0,delay:'1 second'},timeout:'5 minutes'},async()=>{await run(index);if(index+1<range.people)await run(index+1);return {saved:true};});
 await execute('finish');return {status:'completed'};
}
