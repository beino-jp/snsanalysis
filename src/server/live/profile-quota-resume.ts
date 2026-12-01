import {createHash} from 'node:crypto';
import {query,transaction} from '../db';
import {liveLimits} from './budget';
import {liveApifyClient} from './apify-client';
import {validateEngagementAcquisition} from '../../domain/engagement-report';
import {campaignBrief,campaignPlan} from '../../domain/live-campaign';
import {canonical} from './profile-readback';
import {PROFILE_BATCH_SIZE,profileBatchCount,profileBatchCap,RECOVERY_AI_INPUT_TOKENS} from './profile-plan';
import {EXPANDED_AI_OUTPUT_TOKENS} from './estimate';
import {personPrompt} from './person-prompt';
import {promptTokenCeiling} from './token-budget';
import type {RecoveryWorkflow} from './recovery';
import {quotaAuditStep} from './quota-audit-error';
const actor='apify/instagram-profile-scraper';
// Limit this dependency to read methods; starting/deleting runs is not an audit capability.
type QuotaReader={user():{get():Promise<any>;limits():Promise<any>};runs():{list(options:any):PromiseLike<any>}};
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const refuse=():never=>{throw Error('PROFILE_QUOTA_UNAVAILABLE');};
export function profileQuotaPlan(row:any,operations:any[],now=Date.now()){
 const cp=row.checkpoint,period=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date(now));
 if(row.status!=='manual_check_required'||row.period!==period||row.ceiling_yen!==3000||row.actual_yen!==null||row.cost_usd!==null||row.report!==null||row.completed_at!==null||cp?.executionVersion!==2||cp.scopeMode!=='available_likes'||cp.status!=='completed'||cp.profileQuotaRecovery||cp.profileContinuation||cp.previousProfileRuns||cp.profileRepair||cp.profileFormatRecovery||cp.discardedProfileRuns||cp.recovery||cp.pendingResponse||cp.aiContinuation||cp.analysisContinuation||cp.acquisitionRecovery)refuse();
 const source=validateEngagementAcquisition(cp,row.url);campaignBrief.parse(cp.campaign?.brief);campaignPlan.parse(cp.campaign);
 if(!source.names.length||JSON.stringify(cp.names)!==JSON.stringify(source.names)||cp.audience?.people?.length!==0||cp.campaign.people?.length!==0||cp.aiCostUsd!==0||cp.aiUsage?.calls!==0||cp.profilePreflightPeople!==0||cp.profileJournal?.status!=='manual_check_required')refuse();
 const runs=cp.profileJournal?.runs,batch=Array.isArray(runs)?runs.length-1:-1;
 if(batch<0||batch>=profileBatchCount(cp.names.length)||cp.failure?.stage!==`profile-batch-${batch}`||cp.failure.reason!=='PROVIDER_HTTP_403')refuse();
 const started=Date.parse(cp.startedAt),failed=Date.parse(cp.failure.recordedAt);
 if(!Number.isFinite(started)||!Number.isFinite(failed)||failed<started||now<failed||now-failed>86400000)refuse();
 const last=runs[batch],retryPeople=Math.min(PROFILE_BATCH_SIZE,cp.names.length-batch*PROFILE_BATCH_SIZE);
 if(last?.key!=='profiles'||last.actor!==actor||last.status!=='start_unknown'||last.phase!=='starting'||last.runId!==undefined||last.costUsd!==undefined||last.summary!==undefined||last.cleanup!==undefined||last.capUsd!==profileBatchCap(retryPeople)||typeof last.build!=='string'||!last.build)refuse();
 let known=source.costUsd;const ids=new Set();
 for(let i=0;i<batch;i++){
  const r=runs[i],size=Math.min(PROFILE_BATCH_SIZE,cp.names.length-i*PROFILE_BATCH_SIZE);
  if(r.key!=='profiles'||r.actor!==actor||typeof r.runId!=='string'||!r.runId||ids.has(r.runId)||r.status!=='verified'||r.phase!=='verified'||r.cleanup!=='deleted'||r.capUsd!==profileBatchCap(size)||!Number.isFinite(r.costUsd)||r.costUsd<0||r.costUsd>r.capUsd||!Number.isInteger(r.datasetTotal)||r.datasetTotal<0||r.datasetTotal>size||r.summary?.profileRecords!==r.datasetTotal)refuse();
  ids.add(r.runId);known+=r.costUsd;
 }
 const inputs=cp.profileInputs,expected=new Set(cp.names.slice(0,batch*PROFILE_BATCH_SIZE));
 if(!Array.isArray(inputs)||inputs.length!==expected.size||new Set(inputs.map((p:any)=>p.username)).size!==expected.size||inputs.some((p:any)=>!expected.has(p.username)))refuse();
 for(let i=0;i<batch;i++){
  const names=new Set(cp.names.slice(i*PROFILE_BATCH_SIZE,(i+1)*PROFILE_BATCH_SIZE)),saved=inputs.filter((p:any)=>names.has(p.username)),s=runs[i].summary;
  if(s.validProfileRecords!==saved.filter((p:any)=>!p.unavailable).length||s.unavailableProfiles!==saved.filter((p:any)=>p.unavailable).length||s.validProfileRecords+s.unavailableProfiles!==names.size)refuse();
 }
 for(const username of expected){const prompt=personPrompt(cp,username as string);if(prompt.texts.length&&promptTokenCeiling(prompt.formatted)>RECOVERY_AI_INPUT_TOKENS)refuse();}
 const wanted=[['acquire','completed'],['profile-setup','completed'],...runs.map((_:any,i:number)=>[`profile-batch-${i}`,i===batch?'started':'completed'])];
 if(operations.length!==wanted.length||wanted.some(([key,state])=>!operations.some(op=>op.key===key&&op.state===state)))refuse();
 const remainingProfiles=cp.names.length-batch*PROFILE_BATCH_SIZE,profileAllowanceUsd=profileBatchCap(remainingProfiles);
 const estimatedYen=Math.ceil((known+last.capUsd+profileAllowanceUsd+cp.names.length*(RECOVERY_AI_INPUT_TOKENS*0.4+EXPANDED_AI_OUTPUT_TOKENS*1.6)/1e6)*300);
 if(estimatedYen>row.ceiling_yen)throw Error('ANALYSIS_ESTIMATE_LIMIT');
 return {batch,people:cp.names.length,batches:profileBatchCount(cp.names.length),savedProfiles:inputs.filter((p:any)=>!p.unavailable).length,completedSlots:inputs.length,retryPeople,remainingProfiles,estimatedYen,ceilingYen:row.ceiling_yen,unconfirmedCostCeilingUsd:last.capUsd,profileAllowanceUsd,windowStart:new Date(started-120000).toISOString(),windowEnd:new Date(failed+120000).toISOString(),review:hash({version:'profile-quota-1',id:row.id,period:row.period,checkpoint:cp,operations:operations.map(op=>({key:op.key,state:op.state})).sort((a,b)=>a.key.localeCompare(b.key))})};
}
export function profileQuotaCandidate(row:any,operations:any[]){try{return profileQuotaPlan(row,operations);}catch{return null;}}
// These provider operations only inspect the account and run list. No Actor is
// started, resurrected, aborted or deleted during either preview or audit.
export async function auditProfileQuota(plan:ReturnType<typeof profileQuotaPlan>,client:QuotaReader,now=Date.now()){
 if(now<Date.parse(plan.windowEnd))throw Error('PROFILE_QUOTA_AUDIT_WAIT');
 const user=await quotaAuditStep('account',()=>client.user().get()),limits=await quotaAuditStep('limits',()=>client.user().limits());
 await quotaAuditStep('limits',()=>{if(user?.isPaying!==true||user.plan?.isEnabled!==true||typeof user.id!=='string'||!user.id||!Number.isFinite(limits?.limits?.maxMonthlyUsageUsd)||!Number.isFinite(limits?.current?.monthlyUsageUsd)||limits.current.monthlyUsageUsd<0||limits.limits.maxMonthlyUsageUsd-limits.current.monthlyUsageUsd<plan.profileAllowanceUsd+plan.unconfirmedCostCeilingUsd)throw Error('PROFILE_QUOTA_ACCOUNT_LIMIT');});
 const page=await quotaAuditStep('runs',()=>client.runs().list({limit:1,desc:true,startedAfter:plan.windowStart,startedBefore:plan.windowEnd}));
 await quotaAuditStep('runs',()=>{if(!page||!Array.isArray(page.items)||page.offset!==0||page.count!==0||page.total!==0||page.items.length!==0)throw Error('PROFILE_QUOTA_RUN_UNCONFIRMED');});
 return {checkedAt:new Date(now).toISOString(),accountHash:hash(user.id),paidPlanVerified:true,noRunObserved:true,windowStart:plan.windowStart,windowEnd:plan.windowEnd};
}
async function inspect(owner:string,id:string,binding:RecoveryWorkflow,client:QuotaReader){
 const email=owner.toLowerCase(),row=(await quotaAuditStep('source',()=>query('SELECT * FROM live_analyses WHERE id=$1 AND owner_email=$2',[id,email])))[0];
 if(!row)refuse();
 const plan=await quotaAuditStep('source',async()=>profileQuotaPlan(row,await query('SELECT key,state FROM live_operations WHERE analysis_id=$1 ORDER BY key',[id])));
 await quotaAuditStep('workflow',async()=>{const old=await(await binding.get(`live-${id}`)).status();if(!['errored','terminated'].includes(old.status))throw Error('RECOVERY_WORKFLOW_NOT_STOPPED');});
 const audit=await auditProfileQuota(plan,client);
 return {row,plan,audit,review:hash({source:plan.review,account:audit.accountHash})};
}
export async function previewProfileQuota(owner:string,id:string,binding:RecoveryWorkflow,client:QuotaReader=liveApifyClient(process.env.APIFY_TOKEN!)){
 await quotaAuditStep('configuration',liveLimits);const {row,plan,review}=await inspect(owner,id,binding,client);
 const ledger=(await quotaAuditStep('budget',()=>query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[row.period])))[0];
 if(!ledger||ledger.reserved_yen<3000||ledger.spent_yen+ledger.reserved_yen>liveLimits().monthly)refuse();
 const {windowStart,windowEnd,profileAllowanceUsd,...publicPlan}=plan;return {...publicPlan,review};
}
export async function resumeProfileQuota(owner:string,id:string,review:string,binding:RecoveryWorkflow,client:QuotaReader=liveApifyClient(process.env.APIFY_TOKEN!)){
 const {monthly}=await quotaAuditStep('configuration',liveLimits),{row,plan,audit,review:expectedReview}=await inspect(owner,id,binding,client);
 if(expectedReview!==review)refuse();const workflowId=`live-profile-quota-${id}-${plan.batch}`;
 await transaction(async q=>{
  const ledger=(await q('SELECT * FROM live_budget_months WHERE period=$1 FOR UPDATE',[row.period]))[0];
  const locked=(await q('SELECT * FROM live_analyses WHERE id=$1 AND owner_email=$2 FOR UPDATE',[id,owner.toLowerCase()]))[0];
  const ops=await q('SELECT key,state FROM live_operations WHERE analysis_id=$1 FOR UPDATE',[id]);
  if(profileQuotaPlan(locked,ops).review!==plan.review||!ledger||ledger.reserved_yen<3000||ledger.spent_yen+ledger.reserved_yen>monthly)refuse();
  const cp=locked.checkpoint,originalStart=cp.profileJournal.runs[plan.batch];
  const recovery={batch:plan.batch,workflowId,review,dispatch:'requested',audit,originalStart,sourceFailure:cp.failure,sourceWorkflowFailure:cp.workflowFailure,unconfirmedCostCeilingUsd:plan.unconfirmedCostCeilingUsd,priorKnownCostUsd:0};
  const next={...cp,profileQuotaRecovery:recovery,profileJournal:{...cp.profileJournal,status:'ready',runs:cp.profileJournal.runs.slice(0,plan.batch)},profilePreflightPeople:plan.completedSlots};delete next.failure;delete next.workflowFailure;
  await q("UPDATE live_analyses SET status='queued',error=NULL,checkpoint=$2 WHERE id=$1",[id,JSON.stringify(next)]);
 });
 try{await binding.create({id:workflowId,params:{id,mode:'profiles',startBatch:plan.batch}});}
 catch{await query("UPDATE live_analyses SET checkpoint=jsonb_set(checkpoint,'{profileQuotaRecovery,dispatch}',to_jsonb('unknown'::text)) WHERE id=$1 AND checkpoint->'profileQuotaRecovery'->>'workflowId'=$2",[id,workflowId]);throw Error('RECOVERY_DISPATCH_UNCONFIRMED');}
 await query("UPDATE live_analyses SET checkpoint=jsonb_set(checkpoint,'{profileQuotaRecovery,dispatch}',to_jsonb('confirmed'::text)) WHERE id=$1 AND checkpoint->'profileQuotaRecovery'->>'workflowId'=$2",[id,workflowId]);
 return {id};
}
