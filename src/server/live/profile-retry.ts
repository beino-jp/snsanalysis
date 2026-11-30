import {createHash} from 'node:crypto';
import {validateEngagementAcquisition} from '../../domain/engagement-report';
import {campaignBrief,campaignPlan} from '../../domain/live-campaign';
import {canonical} from './profile-readback';
import {PROFILE_BATCH_SIZE,profileBatchCount,profileBatchCap,RECOVERY_AI_INPUT_TOKENS} from './profile-plan';
import {EXPANDED_AI_OUTPUT_TOKENS} from './estimate';
export function profileRetryPlan(row:any,operations:any[]){
 const cp=row.checkpoint,period=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
 const refuse=()=>{throw Error('CONTINUATION_UNAVAILABLE');};
 if(row.status!=='manual_check_required'||row.period!==period||row.ceiling_yen!==3000||row.actual_yen!==null||row.cost_usd!==null||row.report!==null||row.completed_at!==null||cp?.executionVersion!==2||cp.scopeMode!=='available_likes'||cp.pendingResponse||cp.profileFormatRecovery||cp.discardedProfileRuns||cp.profileContinuation?.dispatch!=='confirmed'||cp.profileContinuation.workflowId!==`live-profile-continuation-${row.id}`||cp.profileRepair?.dispatch!=='confirmed'||cp.profileRepair.workflowId!==`live-profile-repair-${row.id}`)refuse();
 const source=validateEngagementAcquisition(cp,row.url);campaignBrief.parse(cp.campaign?.brief);campaignPlan.parse(cp.campaign);
 if(!Array.isArray(cp.names)||JSON.stringify(cp.names)!==JSON.stringify(source.names)||cp.audience?.people?.length!==0||cp.campaign.people?.length!==0||cp.aiCostUsd!==0)refuse();
 const runs=cp.profileJournal?.runs,batch=Array.isArray(runs)?runs.length-1:-1,restored=cp.profileRepair.batch;
 if(!Number.isInteger(restored)||restored<0||restored>=batch||batch>=profileBatchCount(cp.names.length)||cp.failure?.stage!==`profile-batch-${batch}`||cp.failure.reason!=='PROFILE_OUTPUT_INVALID'||cp.profilePreflightPeople!==batch*PROFILE_BATCH_SIZE)refuse();
 let cost=0,saved=0;const ids=new Set<string>();
 for(let i=0;i<runs.length;i++){
  const r=runs[i],size=Math.min(PROFILE_BATCH_SIZE,cp.names.length-i*PROFILE_BATCH_SIZE);
  if(r.key!=='profiles'||r.actor!=='apify/instagram-profile-scraper'||typeof r.runId!=='string'||!r.runId||ids.has(r.runId)||r.capUsd!==profileBatchCap(size)||!Number.isFinite(r.costUsd)||r.costUsd<0||r.costUsd>r.capUsd||!Number.isInteger(r.datasetTotal)||r.datasetTotal<0||r.datasetTotal>size||r.cleanup!=='deleted')refuse();
  ids.add(r.runId);cost+=r.costUsd;
  if(i<batch){if(r.status!=='verified'||!Number.isInteger(r.summary?.profileRecords)||r.summary.profileRecords<0||r.summary.profileRecords>size)refuse();saved+=r.summary.profileRecords;}
  else if(r.status!=='SUCCEEDED'||r.phase!=='reading'||r.failureReason!=='PROFILE_OUTPUT_INVALID'||r.summary!==undefined)refuse();
 }
 const profiles=cp.profileInputs,expected=new Set(cp.names.slice(0,batch*PROFILE_BATCH_SIZE));
 if(!Array.isArray(profiles)||profiles.length!==saved||new Set(profiles.map((p:any)=>p.username)).size!==saved||profiles.some((p:any)=>!expected.has(p.username)||p.unavailable))refuse();
 const prior=cp.previousProfileRuns;
 if(!Array.isArray(prior)||prior.length!==1||prior[0].cleanup!=='deleted'||prior[0].actor!=='apify/instagram-profile-scraper'||!Number.isFinite(prior[0].capUsd)||prior[0].capUsd<=0||prior[0].capUsd>1.3)refuse();
 const known=Number.isFinite(prior[0].costUsd)&&prior[0].costUsd>=0&&prior[0].costUsd<=prior[0].capUsd,unknown=known?0:prior[0].capUsd,priorCost=known?prior[0].costUsd:0;
 if((prior[0].costUsd!==undefined&&!known)||cp.profileContinuation.unconfirmedCostCeilingUsd!==unknown||cp.profileContinuation.priorKnownCostUsd!==priorCost)refuse();
 const expectedOps=[['acquire','completed'],['profiles','started'],['profile-setup','completed'],[`profile-readback-${restored}`,'completed'],...runs.map((_:any,i:number)=>[`profile-batch-${i}`,i===batch?'started':'completed'])];
 if(operations.length!==expectedOps.length||expectedOps.some(([key,state])=>!operations.some(op=>op.key===key&&op.state===state)))refuse();
 const estimatedYen=Math.ceil((source.costUsd+cost+priorCost+unknown+profileBatchCap(cp.names.length-batch*PROFILE_BATCH_SIZE)+cp.names.length*(RECOVERY_AI_INPUT_TOKENS*0.4+EXPANDED_AI_OUTPUT_TOKENS*1.6)/1e6)*300);
 if(estimatedYen>row.ceiling_yen)throw Error('ANALYSIS_ESTIMATE_LIMIT');
 const review=createHash('sha256').update(JSON.stringify(canonical({version:'profile-format-retry-1',id:row.id,url:row.url,period:row.period,ceilingYen:row.ceiling_yen,checkpoint:cp,operations:operations.map(op=>({key:op.key,state:op.state})).sort((a,b)=>a.key.localeCompare(b.key))}))).digest('hex');
 return {kind:'retry' as const,batch,people:cp.names.length,batches:profileBatchCount(cp.names.length),savedProfiles:saved,retryPeople:Math.min(PROFILE_BATCH_SIZE,cp.names.length-batch*PROFILE_BATCH_SIZE),estimatedYen,ceilingYen:row.ceiling_yen,unconfirmedCostCeilingUsd:unknown,priorKnownCostUsd:priorCost,review};
}
