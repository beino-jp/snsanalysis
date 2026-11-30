import {profileBatchCount,type LiveStage} from './profile-plan';
// Only small numeric/status results enter Workflow storage. Paid-unit intent and
// personal data remain in PostgreSQL, including within a two-person AI step.
export async function orchestrateLive(step:{do<T>(name:string,options:any,fn:()=>Promise<T>):Promise<T>},v2:boolean,run:(stage:LiveStage)=>Promise<void>,count:()=>Promise<number>){
 const execute=async(stage:LiveStage)=>{await step.do(`live-${stage}`,{retries:{limit:0,delay:'1 second'},timeout:stage==='acquire'||stage==='profiles'||(typeof stage==='string'&&stage.startsWith('profile-batch-'))?'15 minutes':'5 minutes'},async()=>{await run(stage);return {saved:true};});};
 await execute('acquire');
 if(!v2)await execute('profiles');
 const people=await step.do('live-audience-count',{retries:{limit:0,delay:'1 second'},timeout:'1 minute'},count);
 if(v2){
  await execute('profile-setup');
  for(let batch=0;batch<profileBatchCount(people);batch++)await execute(`profile-batch-${batch}`);
  await execute('profile-finish');
  for(let index=0;index<people;index+=2)await step.do(`live-audience-${index}`,{retries:{limit:0,delay:'1 second'},timeout:'5 minutes'},async()=>{await run(index);if(index+1<people)await run(index+1);return {saved:true};});
 }else for(let index=0;index<people;index++)await execute(index);
 await execute('finish');
 return {status:'completed'};
}
