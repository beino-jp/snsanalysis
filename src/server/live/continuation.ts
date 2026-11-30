import {createHash} from 'node:crypto';
import {query,transaction} from '../db';
import {liveLimits} from './budget';
import {validateEngagementAcquisition} from '../../domain/engagement-report';
import {campaignPlan,campaignBrief} from '../../domain/live-campaign';
import {profileBatchCount,profileBatchCap,RECOVERY_AI_INPUT_TOKENS} from './profile-plan';
import {EXPANDED_AI_OUTPUT_TOKENS} from './estimate';
import {profileReadbackPlan} from './profile-readback';
import {profileRetryPlan} from './profile-retry';
import {aiContinuationPlan} from './ai-continuation';
import type {RecoveryWorkflow} from './recovery';
const period=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
function canonical(value:any):any{if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([key,item])=>[key,canonical(item)]));return value;}
export function continuationPlan(row:Record<string,any>,operations:Record<string,any>[]){
 if(row.checkpoint?.profileJournal?.status==='completed')return aiContinuationPlan(row,operations);
 if(row.checkpoint?.executionVersion===2)return row.checkpoint.profileRepair?profileRetryPlan(row,operations):profileReadbackPlan(row,operations);
 const cp=row.checkpoint;
 if(row.status!=='manual_check_required'||row.period!==period()||row.ceiling_yen!==3000||row.actual_yen!==null||row.cost_usd!==null||row.report!==null||row.completed_at!==null||!cp||cp.scopeMode!=='available_likes'||cp.executionVersion===2||cp.profileContinuation||cp.recovery||cp.previousProfileRuns||cp.pendingResponse)throw Error('CONTINUATION_UNAVAILABLE');
 if(cp.status!=='completed'||!Array.isArray(cp.profileInputs)||cp.profileInputs.length||!Array.isArray(cp.audience?.people)||cp.audience.people.length||!Number.isFinite(cp.aiCostUsd)||cp.aiCostUsd<0||cp.aiCostUsd>0.00576)throw Error('CONTINUATION_UNAVAILABLE');
 campaignBrief.parse(cp.campaign?.brief);campaignPlan.parse(cp.campaign);
 if(!Array.isArray(cp.campaign.people)||cp.campaign.people.length)throw Error('CONTINUATION_UNAVAILABLE');
 const acquisition=validateEngagementAcquisition(cp,row.url);
 if(!Array.isArray(cp.names)||!cp.names.length||cp.names.length!==acquisition.names.length||cp.names.some((name:string,i:number)=>name!==acquisition.names[i]))throw Error('CONTINUATION_UNAVAILABLE');
 const runs=cp.profileJournal?.runs;
 if(!Array.isArray(runs)||runs.length!==1)throw Error('CONTINUATION_UNAVAILABLE');
 const prior=runs[0];
 if(prior.key!=='profiles'||prior.actor!=='apify/instagram-profile-scraper'||typeof prior.runId!=='string'||!prior.runId||prior.cleanup!=='deleted'||prior.status==='verified'||!Number.isFinite(prior.capUsd)||prior.capUsd<=0||prior.capUsd>1.3)throw Error('CONTINUATION_UNAVAILABLE');
 const known=Number.isFinite(prior.costUsd)&&prior.costUsd>=0&&prior.costUsd<=prior.capUsd;
 if(prior.costUsd!==undefined&&!known)throw Error('CONTINUATION_UNAVAILABLE');
 if(operations.length!==2||!operations.some(op=>op.key==='acquire'&&op.state==='completed')||!operations.some(op=>op.key==='profiles'&&op.state==='started'))throw Error('CONTINUATION_UNAVAILABLE');
 const people=cp.names.length,unconfirmedCostCeilingUsd=known?0:prior.capUsd,priorKnownCostUsd=known?prior.costUsd:0;
 const estimate=Math.ceil((acquisition.costUsd+cp.aiCostUsd+priorKnownCostUsd+unconfirmedCostCeilingUsd+profileBatchCap(people)+people*(RECOVERY_AI_INPUT_TOKENS*0.4+EXPANDED_AI_OUTPUT_TOKENS*1.6)/1e6)*300);
 if(estimate>row.ceiling_yen)throw Error('ANALYSIS_ESTIMATE_LIMIT');
 const review=createHash('sha256').update(JSON.stringify(canonical({reviewVersion:1,id:row.id,url:row.url,ceilingYen:row.ceiling_yen,estimatedYen:estimate,period:row.period,checkpoint:cp,operations:operations.map(op=>({key:op.key,state:op.state})).sort((a,b)=>a.key.localeCompare(b.key))}))).digest('hex');
 return {kind:'initial' as const,people,batches:profileBatchCount(people),estimatedYen:estimate,ceilingYen:row.ceiling_yen,unconfirmedCostCeilingUsd,priorKnownCostUsd,review};
}
export function continuationPreview(row:Record<string,any>,operations:Record<string,any>[]){try{return continuationPlan(row,operations);}catch{return null;}}
export async function continueLiveAcquisition(owner:string,id:string,review:string,binding:RecoveryWorkflow){
 const {monthly}=liveLimits(),email=owner.toLowerCase();
 const row=(await query('SELECT * FROM live_analyses WHERE id=$1 AND owner_email=$2',[id,email]))[0];
 if(!row)throw Error('CONTINUATION_UNAVAILABLE');
 const preview=continuationPlan(row,await query('SELECT key,state FROM live_operations WHERE analysis_id=$1 ORDER BY key',[id]));
 if(preview.review!==review)throw Error('CONTINUATION_UNAVAILABLE');
 const workflowStatus=await(await binding.get(preview.kind==='remaining'?row.checkpoint.aiContinuation.workflowId:preview.kind==='ai'?(row.checkpoint.profileFormatRecovery?.workflowId??row.checkpoint.profileRepair?.workflowId??row.checkpoint.profileContinuation.workflowId):preview.kind==='retry'?row.checkpoint.profileRepair.workflowId:preview.kind==='readback'?row.checkpoint.profileContinuation.workflowId:`live-${id}`)).status();
 if(!['errored','terminated'].includes(workflowStatus.status))throw Error('RECOVERY_WORKFLOW_NOT_STOPPED');
 const workflowId=preview.kind==='remaining'?`live-remaining-${id}-${preview.index}`:preview.kind==='ai'?`live-ai-${id}-${preview.index}`:preview.kind==='retry'?`live-profile-format-${id}-${preview.batch}`:preview.kind==='readback'?`live-profile-repair-${id}`:`live-profile-continuation-${id}`;
 await transaction(async q=>{
  const ledger=(await q('SELECT * FROM live_budget_months WHERE period=$1 FOR UPDATE',[row.period]))[0];
  const locked=(await q('SELECT * FROM live_analyses WHERE id=$1 AND owner_email=$2 FOR UPDATE',[id,email]))[0];
  const ops=await q('SELECT key,state FROM live_operations WHERE analysis_id=$1 ORDER BY key FOR UPDATE',[id]);
  const plan=continuationPlan(locked,ops);
  if(plan.review!==review||!ledger||ledger.reserved_yen<3000||ledger.spent_yen+ledger.reserved_yen>monthly)throw Error('CONTINUATION_UNAVAILABLE');
  const cp=plan.kind==='remaining'?{...locked.checkpoint,analysisContinuation:{index:plan.index,workflowId,review,dispatch:'requested',sourceWorkflowFailure:locked.checkpoint.workflowFailure}}:plan.kind==='ai'?{...locked.checkpoint,aiContinuation:{index:plan.index,retryCurrent:plan.retryCurrent,workflowId,review,dispatch:'requested',priorResponse:{operation:locked.checkpoint.pendingResponse.operation,contentPresent:!!locked.checkpoint.pendingResponse.content,costAccounted:true}}}:plan.kind==='retry'?{...locked.checkpoint,discardedProfileRuns:[locked.checkpoint.profileJournal.runs[plan.batch]],profileJournal:{...locked.checkpoint.profileJournal,runs:locked.checkpoint.profileJournal.runs.slice(0,plan.batch)},profileFormatRecovery:{batch:plan.batch,workflowId,review,dispatch:'requested'}}:plan.kind==='readback'?{...locked.checkpoint,profileRepair:{batch:plan.batch,workflowId,review,dispatch:'requested'}}:{...locked.checkpoint,executionVersion:2,previousProfileRuns:locked.checkpoint.profileJournal.runs,profileContinuation:{workflowId,review,unconfirmedCostCeilingUsd:plan.unconfirmedCostCeilingUsd,priorKnownCostUsd:plan.priorKnownCostUsd,estimatedYen:plan.estimatedYen,requestedAt:new Date().toISOString(),dispatch:'requested'}};
  if(plan.kind==='initial'){delete cp.profileJournal;delete cp.profileInputs;}
  if(plan.kind==='ai')delete cp.pendingResponse;
  if(plan.kind==='remaining')delete cp.workflowFailure;
  delete cp.failure;
  await q("UPDATE live_analyses SET status='queued',error=NULL,checkpoint=$2 WHERE id=$1",[id,JSON.stringify(cp)]);
 });
 try{await binding.create({id:workflowId,params:preview.kind==='remaining'?{id,mode:'remaining',startIndex:preview.index}:{id}});}
 catch{
  const key=preview.kind==='remaining'?'analysisContinuation':preview.kind==='ai'?'aiContinuation':preview.kind==='retry'?'profileFormatRecovery':preview.kind==='readback'?'profileRepair':'profileContinuation';
  await query("UPDATE live_analyses SET checkpoint=jsonb_set(checkpoint,ARRAY[$3,'dispatch'],to_jsonb('unknown'::text)) WHERE id=$1 AND checkpoint->$3->>'workflowId'=$2",[id,workflowId,key]);
  throw Error('RECOVERY_DISPATCH_UNCONFIRMED');
 }
 const key=preview.kind==='remaining'?'analysisContinuation':preview.kind==='ai'?'aiContinuation':preview.kind==='retry'?'profileFormatRecovery':preview.kind==='readback'?'profileRepair':'profileContinuation';
 await query("UPDATE live_analyses SET checkpoint=jsonb_set(checkpoint,ARRAY[$3,'dispatch'],to_jsonb('confirmed'::text)) WHERE id=$1 AND checkpoint->$3->>'workflowId'=$2",[id,workflowId,key]);
 return {id};
}
