import {reviewQuality} from './quality-review';
import {continuationPreview} from './continuation';
import {profileStage} from './profile-plan';
import {failureSnapshot} from './failure';
import {query} from '../db';
import {liveLimits} from './budget';
import {recoverablePreflight} from './recovery-state';
import {profileQuotaCandidate} from './profile-quota-resume';
import {likesRecoveryPreview} from './likes-recovery';
const list=(value:unknown):any[]=>Array.isArray(value)?value:[];
const state=(value:unknown)=>['queued','acquiring','profiles','analyzing','completed','cancelling','cancelled','cancel_check_required','manual_check_required','budget_stopped'].includes(String(value))?String(value):'unknown';
const count=(value:unknown,max=1020)=>Number.isInteger(value)&&Number(value)>=0&&Number(value)<=max?Number(value):null;
const amount=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
function runSnapshot(run:any,index:number){
 return {batch:index+1,step:['post','comments','likes','profiles'].includes(run?.key)?run.key:'unknown',status:['starting','start_unknown','READY','RUNNING','SUCCEEDED','FAILED','ABORTED','TIMED-OUT','verified'].includes(run?.status)?run.status:'unknown',phase:['starting','waiting','reading','saving','verified'].includes(run?.phase)?run.phase:'unknown',cleanup:['pending','deleted','manual_cleanup_required','retained_for_recovery'].includes(run?.cleanup)?run.cleanup:'unknown',capUsd:amount(run?.capUsd),costUsd:amount(run?.costUsd),datasetTotal:count(run?.datasetTotal),savedRecords:count(run?.summary?.[({post:'postRecords',comments:'commentRecords',likes:'likerRecords',profiles:'profileRecords'} as Record<string,string>)[run?.key]]),availableProfiles:count(run?.summary?.validProfileRecords),unavailableProfiles:count(run?.summary?.unavailableProfiles),reason:failureSnapshot('profiles',run?.failureReason).reason};
}
export function diagnosticSnapshot(row:Record<string,any>,operations:Record<string,any>[]){
 const checkpoint=row.checkpoint??{};
 const failure=checkpoint.failure??checkpoint.workflowFailure;
 const analysisFinished=row.report?.source==='server-analysis'&&row.report.analysisFinished===true&&row.report.billingPending===true;
 const runs=list(checkpoint.runs),profiles=list(checkpoint.profileJournal?.runs);
 return {
  qualityReview:reviewQuality(row.report),
  continuation:continuationPreview(row,operations),profileQuota:profileQuotaCandidate(row,operations)?{savedProfiles:list(checkpoint.profileInputs).filter(p=>!p.unavailable).length}:null,analysisFinished,billingPending:analysisFinished,
  likesRecovery:likesRecoveryPreview(row,operations),
  id:row.id,status:state(row.status),createdAt:row.created_at,ceilingYen:row.ceiling_yen,actualYen:row.actual_yen,
  acquireState:['created','ready','completed','manual_check_required'].includes(checkpoint.status)?checkpoint.status:'unknown',
  acquisitionRecords:runs.length,acquisitionRunIds:runs.filter(run=>typeof run?.runId==='string'&&run.runId.length>0).length,
  targetPeople:Array.isArray(checkpoint.names)?count(checkpoint.names.length):count(checkpoint.completionCounts?.people),savedProfiles:Array.isArray(checkpoint.profileInputs)?count(checkpoint.profileInputs.filter((p:any)=>!p.unavailable).length):count(checkpoint.completionCounts?.profiles),
  failure:failure?failureSnapshot(failure.stage,failure.reason,failure.provider):null,
  failureRecordedAt:typeof failure?.recordedAt==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(failure.recordedAt)&&Number.isFinite(Date.parse(failure.recordedAt))?failure.recordedAt:null,
  aiContinuation:(checkpoint.analysisContinuation??checkpoint.aiContinuation)&&['requested','confirmed','unknown'].includes((checkpoint.analysisContinuation??checkpoint.aiContinuation).dispatch)&&count((checkpoint.analysisContinuation??checkpoint.aiContinuation).index)!==null?{index:(checkpoint.analysisContinuation??checkpoint.aiContinuation).index,dispatch:(checkpoint.analysisContinuation??checkpoint.aiContinuation).dispatch}:null,
  profileRuns:profiles.map(runSnapshot),acquisitionRuns:runs.map(runSnapshot),
  profileRecords:profiles.length,profileRunIds:profiles.filter(run=>typeof run?.runId==='string'&&run.runId.length>0).length,
  analyzedPeople:list(row.status==='completed'||analysisFinished?row.report?.audience?.people:checkpoint.audience?.people).length,pendingAiResponse:!!checkpoint.pendingResponse,
  aiResponse:checkpoint.pendingResponse?{finishReason:['stop','length','content_filter'].includes(checkpoint.pendingResponse.finishReason)?checkpoint.pendingResponse.finishReason:'unknown',costAccounted:typeof checkpoint.pendingResponse.costAccounted==='boolean'?checkpoint.pendingResponse.costAccounted:null,refused:typeof checkpoint.pendingResponse.refused==='boolean'?checkpoint.pendingResponse.refused:null,outputLimit:count(checkpoint.pendingResponse.outputLimit,3200)}:null,
  canRecover:recoverablePreflight(row,operations),
  recoveryState:['requested','confirmed','unknown'].includes(checkpoint.recovery?.dispatch)?checkpoint.recovery.dispatch:null,
  operations:operations.filter(op=>/^ai-(?:resume|retry)-\d{1,4}$/.test(op.key)&&Number(op.key.split('-')[2])<1020||/^profile-(?:quota|readback|retry)-(?:[0-9]|[1-4][0-9]|50)$/.test(op.key)||profileStage(op.key)||['acquire','acquire-likes-retry','profiles','preflight-before-recovery'].includes(op.key)||(/^\d{1,4}$/.test(op.key)&&Number(op.key)<1020)).map(op=>({stage:op.key,state:['started','completed'].includes(op.state)?op.state:'unknown'})),
 };
}
export async function latestLiveDiagnostic(owner:string){
 const row=(await query('SELECT id,url,status,created_at,period,ceiling_yen,actual_yen,cost_usd,report,completed_at,checkpoint FROM live_analyses WHERE owner_email=$1 ORDER BY created_at DESC LIMIT 1',[owner.toLowerCase()]))[0];
 if(!row)return null;
 const operations=await query('SELECT key,state FROM live_operations WHERE analysis_id=$1 ORDER BY key',[row.id]);
 const snapshot=diagnosticSnapshot(row,operations);
 if(snapshot.continuation){try{const ledger=(await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[row.period]))[0];if(!ledger||ledger.reserved_yen<3000||ledger.spent_yen+ledger.reserved_yen>liveLimits().monthly)snapshot.continuation=null;}catch{snapshot.continuation=null;}}
 return snapshot;
}
