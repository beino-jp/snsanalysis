import {createHash} from 'node:crypto';
import {query,transaction} from '../db';
import {liveLimits} from './budget';
import {liveApifyClient} from './apify-client';
import {parseValidationReport} from '../../domain/validation-report';
import {engagementIdentity,mergeEngagements} from '../../domain/engagements';
import {campaignBrief,campaignPlan} from '../../domain/live-campaign';
import {canonical} from './profile-readback';
import {profileBatchCap,RECOVERY_AI_INPUT_TOKENS} from './profile-plan';
import {EXPANDED_AI_OUTPUT_TOKENS} from './estimate';
import {readApify} from '../../../scripts/lib/apify-read.mjs';
import type {RecoveryWorkflow} from './recovery';
const refuse=():never=>{throw Error('LIKES_RECOVERY_UNAVAILABLE');};
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const runId=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const period=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());

// Only a known, deleted liker run with no saved output can receive this one
// replacement. Finished post/comment records and the original intent survive.
export function likesRecoveryPlan(row:any,operations:any[]){
 const cp=row?.checkpoint;
 if(row?.status!=='manual_check_required'||row.period!==period()||row.ceiling_yen!==3000||row.actual_yen!==null||row.cost_usd!==null||row.report!==null||row.completed_at!==null||cp?.executionVersion!==2||cp.scopeMode!=='available_likes'||cp.status!=='ready')refuse();
 const allowed=['scopeMode','executionVersion','campaign','estimatedYen','startedAt','status','runs','comments','likers','audience','aiCostUsd','aiUsage','postOwner','postOwnerId','names','failure','workflowFailure'];
 if(Object.keys(cp).some(key=>!allowed.includes(key))||cp.failure?.stage!=='acquire'||!['PROVIDER_HTTP_502','PROVIDER_HTTP_503','PROVIDER_HTTP_504'].includes(cp.failure.reason))refuse();
 if(!Number.isFinite(Date.parse(cp.startedAt))||!Number.isFinite(Date.parse(cp.failure.recordedAt))||Date.parse(cp.failure.recordedAt)<Date.parse(cp.startedAt))refuse();
 if(!Array.isArray(cp.runs)||cp.runs.length!==3||!Array.isArray(cp.likers)||cp.likers.length||cp.audience?.people?.length!==0||cp.campaign?.people?.length!==0||!Array.isArray(cp.comments)||cp.comments.length>20)refuse();
 campaignBrief.parse(cp.campaign.brief);campaignPlan.parse(cp.campaign);
 if(cp.audience.version!==1||cp.audience.source!=='public-profile-text'||!Number.isFinite(Date.parse(cp.audience.analyzedAt)))refuse();
 if(!Number.isFinite(cp.aiCostUsd)||cp.aiCostUsd<0||cp.aiCostUsd>0.00576||cp.aiUsage?.provider!=='openai'||cp.aiUsage.model!=='gpt-4.1-mini'||![0,1].includes(cp.aiUsage.calls)||cp.aiUsage.calls===0&&cp.aiCostUsd!==0)refuse();
 const [post,comments,prior]=cp.runs;
 if(post.key!=='post'||comments.key!=='comments'||post.phase!=='verified'||comments.phase!=='verified'||post.capUsd!==0.01||comments.capUsd!==0.09||post.costUsd>post.capUsd||comments.costUsd>comments.capUsd||!cp.runs.every((r:any)=>runId(r.runId))||new Set(cp.runs.map((r:any)=>r.runId)).size!==3)refuse();
 if(prior.key!=='likes'||prior.actor!=='lance_api/instagram-likers-scraper'||prior.build!=='1.0.27'||prior.capUsd!==1.32||!['READY','RUNNING'].includes(prior.status)||prior.phase!=='waiting'||prior.cleanup!=='deleted'||prior.costUsd!==undefined||prior.summary!==undefined||prior.datasetTotal!==undefined)refuse();
 // The provider's historical total can be zero despite returned rows. Validate
 // the saved, verified summaries and contents; do not reinterpret it as no data.
 const saved=parseValidationReport({...cp,status:'completed',runs:[post,comments],audience:undefined,profileInputs:undefined},row.url);
 if(saved.url!==row.url||cp.postOwnerId!==undefined&&(typeof cp.postOwnerId!=='string'||!/^\d{1,40}$/.test(cp.postOwnerId)))refuse();
 const identities=cp.comments.map((c:any)=>{
  if(c.userId!==undefined&&(typeof c.userId!=='string'||!/^\d{1,40}$/.test(c.userId)))refuse();
  return engagementIdentity(c.username,c.userId);
 });
 const members=mergeEngagements(identities,[],cp.postOwner,cp.postOwnerId,1020);
 if(JSON.stringify(cp.names)!==JSON.stringify(members.names)||operations.length!==1||operations[0].key!=='acquire'||operations[0].state!=='started')refuse();
 const maxPeople=1000+cp.comments.length,unconfirmedCostCeilingUsd=prior.capUsd;
 const estimatedYen=Math.ceil((saved.costUsd+cp.aiCostUsd+unconfirmedCostCeilingUsd+1.32+profileBatchCap(maxPeople)+maxPeople*(RECOVERY_AI_INPUT_TOKENS*0.4+EXPANDED_AI_OUTPUT_TOKENS*1.6)/1e6)*300);
 if(estimatedYen>row.ceiling_yen)throw Error('ANALYSIS_ESTIMATE_LIMIT');
 const review=hash({version:'likes-recovery-1',id:row.id,url:row.url,period:row.period,ceilingYen:row.ceiling_yen,checkpoint:cp,operations:operations.map(op=>({key:op.key,state:op.state}))});
 return {savedCommentPeople:members.comments.length,maxPeople,estimatedYen,ceilingYen:row.ceiling_yen,unconfirmedCostCeilingUsd,review};
}
export function likesRecoveryPreview(row:any,operations:any[]){try{return likesRecoveryPlan(row,operations);}catch{return null;}}
type DeletedRunReader={run(id:string):{get():Promise<any>}};
export async function verifyDeletedLikerRun(reader:DeletedRunReader,id:string){
 let run;
 try{run=await readApify(()=>reader.run(id).get());}
 catch(error){if((error as {statusCode?:number})?.statusCode!==404)throw error;}
 if(run!==undefined&&run!==null)throw Error('LIKES_PRIOR_RUN_UNCONFIRMED');
}
export async function resumeDeletedLikers(owner:string,id:string,review:string,binding:RecoveryWorkflow,reader:DeletedRunReader=liveApifyClient(process.env.APIFY_TOKEN!)){
 const {monthly}=liveLimits(),email=owner.toLowerCase();
 const row=(await query('SELECT * FROM live_analyses WHERE id=$1 AND owner_email=$2',[id,email]))[0];
 if(!row)refuse();
 const plan=likesRecoveryPlan(row,await query('SELECT key,state FROM live_operations WHERE analysis_id=$1 ORDER BY key',[id]));
 if(plan.review!==review)refuse();
 const stopped=await(await binding.get(`live-${id}`)).status();
 if(!['errored','terminated'].includes(stopped.status))throw Error('RECOVERY_WORKFLOW_NOT_STOPPED');
 await verifyDeletedLikerRun(reader,row.checkpoint.runs[2].runId);
 const workflowId=`live-likes-recovery-${id}`;
 await transaction(async q=>{
  const ledger=(await q('SELECT * FROM live_budget_months WHERE period=$1 FOR UPDATE',[row.period]))[0];
  const locked=(await q('SELECT * FROM live_analyses WHERE id=$1 AND owner_email=$2 FOR UPDATE',[id,email]))[0];
  const ops=await q('SELECT key,state FROM live_operations WHERE analysis_id=$1 FOR UPDATE',[id]);
  if(likesRecoveryPlan(locked,ops).review!==review||!ledger||ledger.reserved_yen<3000||ledger.spent_yen+ledger.reserved_yen>monthly)refuse();
  const cp=locked.checkpoint;
  const recovery={workflowId,sourceReview:review,dispatch:'requested',originalStart:cp.runs[2],sourceFailure:cp.failure,sourceWorkflowFailure:cp.workflowFailure,unconfirmedCostCeilingUsd:plan.unconfirmedCostCeilingUsd,priorKnownCostUsd:0,estimatedYen:plan.estimatedYen,deletedRunCheckedAt:new Date().toISOString()};
  const next={...cp,runs:cp.runs.slice(0,2),acquisitionRecovery:recovery};delete next.failure;delete next.workflowFailure;
  await q("UPDATE live_analyses SET status='queued',error=NULL,checkpoint=$2 WHERE id=$1",[id,JSON.stringify(next)]);
 });
 try{await binding.create({id:workflowId,params:{id,mode:'likes'}});}
 catch{await query("UPDATE live_analyses SET checkpoint=jsonb_set(checkpoint,'{acquisitionRecovery,dispatch}',to_jsonb('unknown'::text)) WHERE id=$1 AND checkpoint->'acquisitionRecovery'->>'workflowId'=$2",[id,workflowId]);throw Error('RECOVERY_DISPATCH_UNCONFIRMED');}
 await query("UPDATE live_analyses SET checkpoint=jsonb_set(checkpoint,'{acquisitionRecovery,dispatch}',to_jsonb('confirmed'::text)) WHERE id=$1 AND checkpoint->'acquisitionRecovery'->>'workflowId'=$2",[id,workflowId]);
 return {id};
}

// Recheck the original evidence immediately before the single replacement start.
export function activeLikesRecoveryPlan(row:any,operations:any[]){
 const cp=row.checkpoint,r=cp?.acquisitionRecovery;
 if(!r||r.workflowId!==`live-likes-recovery-${row.id}`||!['requested','confirmed','unknown'].includes(r.dispatch)||!Array.isArray(cp.runs)||cp.runs.length!==2||operations.length!==2||!operations.some(op=>op.key==='acquire'&&op.state==='started')||!operations.some(op=>op.key==='acquire-likes-retry'&&op.state==='started'))refuse();
 const source={...cp,runs:[...cp.runs,r.originalStart],failure:r.sourceFailure};delete source.acquisitionRecovery;
 if(r.sourceWorkflowFailure)source.workflowFailure=r.sourceWorkflowFailure;else delete source.workflowFailure;
 const plan=likesRecoveryPlan({...row,status:'manual_check_required',checkpoint:source},[{key:'acquire',state:'started'}]);
 if(plan.review!==r.sourceReview||r.unconfirmedCostCeilingUsd!==plan.unconfirmedCostCeilingUsd||r.priorKnownCostUsd!==0||r.estimatedYen!==plan.estimatedYen)refuse();
 return plan;
}
