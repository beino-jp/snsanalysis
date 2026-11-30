import {createHash} from 'node:crypto';
import {validateEngagementAcquisition} from '../../domain/engagement-report';
import {campaignPlan,campaignBrief} from '../../domain/live-campaign';
import {PROFILE_BATCH_SIZE,profileBatchCount,profileBatchCap,RECOVERY_AI_INPUT_TOKENS} from './profile-plan';
import {EXPANDED_AI_OUTPUT_TOKENS} from './estimate';
export function canonical(value:any):any{if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([key,item])=>[key,canonical(item)]));return value;}
export function profileReadbackPlan(row:any,operations:any[]){
 const cp=row.checkpoint,period=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
 const refuse=()=>{throw Error('CONTINUATION_UNAVAILABLE');};
 if(row.status!=='manual_check_required'||row.period!==period||row.ceiling_yen!==3000||row.actual_yen!==null||row.cost_usd!==null||row.report!==null||row.completed_at!==null||cp?.executionVersion!==2||cp.scopeMode!=='available_likes'||cp.profileRepair||cp.pendingResponse||cp.profileContinuation?.dispatch!=='confirmed'||cp.profileContinuation.workflowId!==`live-profile-continuation-${row.id}`)refuse();
 const acquired=validateEngagementAcquisition(cp,row.url);
 campaignBrief.parse(cp.campaign?.brief);campaignPlan.parse(cp.campaign);
 if(!Array.isArray(cp.names)||cp.names.length!==acquired.names.length||cp.names.some((name:string,i:number)=>name!==acquired.names[i])||cp.audience?.people?.length!==0||cp.campaign.people?.length!==0||cp.aiCostUsd!==0)refuse();
 const runs=cp.profileJournal?.runs,batch=Array.isArray(runs)?runs.length-1:-1;
 if(batch<0||batch>=profileBatchCount(cp.names.length)||cp.failure?.stage!==`profile-batch-${batch}`||cp.profilePreflightPeople!==batch*PROFILE_BATCH_SIZE)refuse();
 let cost=0,saved=0;
 for(let i=0;i<runs.length;i++){
  const r=runs[i],size=Math.min(PROFILE_BATCH_SIZE,cp.names.length-i*PROFILE_BATCH_SIZE);
  if(r.key!=='profiles'||r.actor!=='apify/instagram-profile-scraper'||typeof r.runId!=='string'||!r.runId||r.capUsd!==profileBatchCap(size)||!Number.isFinite(r.costUsd)||r.costUsd<0||r.costUsd>r.capUsd||!Number.isInteger(r.datasetTotal)||r.datasetTotal<0||r.datasetTotal>size||r.summary?.profileRecords!==r.datasetTotal)refuse();
  if(i<batch){if(r.status!=='verified'||r.cleanup!=='deleted')refuse();saved+=r.datasetTotal;}
  else if(r.status!=='SUCCEEDED'||r.phase!=='saving'||!['retained_for_recovery',undefined].includes(r.cleanup))refuse();
  cost+=r.costUsd;
 }
 const profiles=cp.profileInputs,expected=new Set(cp.names.slice(0,batch*PROFILE_BATCH_SIZE));
 if(!Array.isArray(profiles)||profiles.length!==saved||new Set(profiles.map((p:any)=>p.username)).size!==saved||profiles.some((p:any)=>!expected.has(p.username)))refuse();
 const prior=cp.previousProfileRuns;
 if(!Array.isArray(prior)||prior.length!==1||prior[0].cleanup!=='deleted'||prior[0].actor!=='apify/instagram-profile-scraper'||!Number.isFinite(prior[0].capUsd)||prior[0].capUsd<=0||prior[0].capUsd>1.3)refuse();
 const known=Number.isFinite(prior[0].costUsd)&&prior[0].costUsd>=0&&prior[0].costUsd<=prior[0].capUsd;
 const unknown=known?0:prior[0].capUsd,priorCost=known?prior[0].costUsd:0;
 if((prior[0].costUsd!==undefined&&!known)||cp.profileContinuation.unconfirmedCostCeilingUsd!==unknown||cp.profileContinuation.priorKnownCostUsd!==priorCost)refuse();
 const expectedOps=[['acquire','completed'],['profiles','started'],['profile-setup','completed'],...runs.map((_:any,i:number)=>[`profile-batch-${i}`,i===batch?'started':'completed'])];
 if(operations.length!==expectedOps.length||expectedOps.some(([key,state])=>!operations.some(op=>op.key===key&&op.state===state)))refuse();
 const remaining=Math.max(0,cp.names.length-(batch+1)*PROFILE_BATCH_SIZE);
 const estimatedYen=Math.ceil((acquired.costUsd+cost+priorCost+unknown+profileBatchCap(remaining)+cp.names.length*(RECOVERY_AI_INPUT_TOKENS*0.4+EXPANDED_AI_OUTPUT_TOKENS*1.6)/1e6)*300);
 if(estimatedYen>row.ceiling_yen)throw Error('ANALYSIS_ESTIMATE_LIMIT');
 const review=createHash('sha256').update(JSON.stringify(canonical({version:'profile-readback-1',id:row.id,url:row.url,period:row.period,ceilingYen:row.ceiling_yen,checkpoint:cp,operations:operations.map(op=>({key:op.key,state:op.state})).sort((a,b)=>a.key.localeCompare(b.key))}))).digest('hex');
 return {kind:'readback' as const,batch,people:cp.names.length,batches:profileBatchCount(cp.names.length),savedProfiles:saved,estimatedYen,ceilingYen:row.ceiling_yen,unconfirmedCostCeilingUsd:unknown,priorKnownCostUsd:priorCost,review};
}

// Only reads the already-started successful run. This function cannot start an Actor.
export async function readbackProfiles(client:any,entry:any,names:string[],persist:(items:any[])=>Promise<void>,save:()=>Promise<void>){
 const run=await client.run(entry.runId).get();
 if(!run||run.id!==entry.runId||run.status!=='SUCCEEDED'||run.pricingInfo?.pricingModel!=='PAY_PER_EVENT'||!Number.isFinite(run.usageTotalUsd)||Math.abs(run.usageTotalUsd-entry.costUsd)>1e-9||run.usageTotalUsd>entry.capUsd||typeof run.defaultDatasetId!=='string')throw Error('PROFILE_READBACK_UNAVAILABLE');
 const page=await client.dataset(run.defaultDatasetId).listItems({limit:names.length+1,clean:true});
 const requested=new Set(names),seen=new Set<string>();
 if(page.total!==entry.datasetTotal||!Array.isArray(page.items)||page.items.length!==page.total||page.total>names.length)throw Error('PROFILE_READBACK_UNAVAILABLE');
 for(const p of page.items){const name=typeof p.username==='string'?p.username.toLowerCase():'';if(p.error||!requested.has(name)||seen.has(name))throw Error('PROFILE_READBACK_UNAVAILABLE');seen.add(name);}
 await persist(page.items); // Commit bounded text before deleting the external copy.
 entry.status='verified';entry.phase='verified';entry.cleanup='pending';await save();
 try{
  for(const[store,id]of [['dataset',run.defaultDatasetId],['keyValueStore',run.defaultKeyValueStoreId],['requestQueue',run.defaultRequestQueueId]])if(id)await client[store](id).delete();
  await client.run(entry.runId).delete();entry.cleanup='deleted';await save();
 }catch{entry.cleanup='manual_cleanup_required';await save();throw Error('ACTOR_CLEANUP_UNCONFIRMED');}
}
