import {createHash} from 'node:crypto';
import {audiencePerson} from '../../domain/audience';
import {campaignBrief,campaignPlan,campaignFindings} from '../../domain/live-campaign';
import {validateEngagementAcquisition} from '../../domain/engagement-report';
import {canonical} from './profile-readback';
import {PROFILE_BATCH_SIZE,profileBatchCount,profileBatchCap,RECOVERY_AI_INPUT_TOKENS} from './profile-plan';
import {EXPANDED_AI_OUTPUT_TOKENS} from './estimate';
import {aiRemainingEstimate,AI_RETRY_OUTPUT_TOKENS} from './ai-budget';
// A charged, retained response can be resumed; a timeout or unknown charge cannot.
// In old checkpoints a JSON prefix distinguishes structured output from a refusal.
export function retryablePending(p:any){return p?.refused!==true&&p?.finishReason!=='content_filter'&&typeof p?.content==='string'&&/^\s*\{\s*"(?:person|username|gender)"\s*:/.test(p.content);}
export function aiContinuationPlan(row:any,operations:any[]){
 const cp=row.checkpoint,boundary=!!cp&&!cp.pendingResponse,period=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
 const refuse=()=>{throw Error('CONTINUATION_UNAVAILABLE');};
 if(row.status!=='manual_check_required'||row.period!==period||row.ceiling_yen!==3000||row.actual_yen!==null||row.cost_usd!==null||row.report!==null||row.completed_at!==null||cp?.executionVersion!==2||cp.scopeMode!=='available_likes'||(!boundary&&cp.aiContinuation)||cp.analysisContinuation||cp.status!=='completed'||cp.profileJournal?.status!=='completed')refuse();
 const source=validateEngagementAcquisition(cp,row.url);campaignBrief.parse(cp.campaign?.brief);const campaign=campaignPlan.parse(cp.campaign);
 if(JSON.stringify(cp.names)!==JSON.stringify(source.names)||cp.profilePreflightPeople!==cp.names.length||cp.profileContinuation?.dispatch!=='confirmed'||cp.profileContinuation.workflowId!==`live-profile-continuation-${row.id}`)refuse();
 const n=cp.audience?.people?.length,pending=cp.pendingResponse;
 if(!Number.isInteger(n)||n<0||n>=cp.names.length||(!boundary&&(String(cp.failure?.stage)!==String(n)||cp.failure?.reason!=='AI_INCOMPLETE'||pending?.operation!=='campaign_person'))||(boundary&&(n===0||cp.failure))||!Number.isFinite(cp.aiCostUsd)||cp.aiCostUsd<0||cp.aiUsage?.provider!=='openai'||cp.aiUsage.model!=='gpt-4.1-mini'||!Number.isInteger(cp.aiUsage.calls)||cp.aiUsage.calls<1||cp.aiUsage.calls>n+1+(Array.isArray(cp.aiRetries)?cp.aiRetries.length:0)||pending?.costAccounted===false)refuse();
 if(cp.campaign.people?.length!==n)refuse();
 for(let i=0;i<n;i++){
  const person=audiencePerson.parse(cp.audience.people[i]),result=cp.campaign.people[i],findings=campaignFindings.parse(result?.findings);
  if(person.username!==cp.names[i]||result.username!==cp.names[i]||findings.length!==campaign.criteria.length||new Set(findings.map(f=>f.criterionId)).size!==findings.length||findings.some(f=>!campaign.criteria.some(c=>c.id===f.criterionId)))refuse();
 }
 const ids=new Set<string>(),runs=cp.profileJournal.runs;
 if(!Array.isArray(runs)||runs.length!==profileBatchCount(cp.names.length))refuse();
 for(let i=0;i<runs.length;i++){
  const r=runs[i],size=Math.min(PROFILE_BATCH_SIZE,cp.names.length-i*PROFILE_BATCH_SIZE);
  if(r.key!=='profiles'||r.actor!=='apify/instagram-profile-scraper'||typeof r.runId!=='string'||!r.runId||ids.has(r.runId)||r.status!=='verified'||r.cleanup!=='deleted'||r.capUsd!==profileBatchCap(size)||!Number.isFinite(r.costUsd)||r.costUsd<0||r.costUsd>r.capUsd||!Number.isInteger(r.summary?.profileRecords)||r.summary.profileRecords<0||r.summary.profileRecords>size)refuse();ids.add(r.runId);
 }
 const inputs=cp.profileInputs,names=new Set(cp.names);
 if(!Array.isArray(inputs)||inputs.length>cp.names.length||new Set(inputs.map((p:any)=>p.username)).size!==inputs.length||inputs.some((p:any)=>!names.has(p.username)))refuse();
 for(let i=0;i<runs.length;i++){
  const requested=new Set(cp.names.slice(i*PROFILE_BATCH_SIZE,(i+1)*PROFILE_BATCH_SIZE)),saved=inputs.filter((p:any)=>requested.has(p.username)),summary=runs[i].summary;
  if(summary.validProfileRecords===undefined){if(saved.length!==summary.profileRecords)refuse();}
  else if(!Number.isInteger(summary.validProfileRecords)||summary.validProfileRecords<0||summary.validProfileRecords>requested.size||saved.length!==requested.size||saved.filter((p:any)=>!p.unavailable).length!==summary.validProfileRecords||summary.unavailableProfiles!==requested.size-summary.validProfileRecords)refuse();
 }
 const prior=cp.previousProfileRuns;
 if(!Array.isArray(prior)||prior.length!==1||prior[0].cleanup!=='deleted'||prior[0].actor!=='apify/instagram-profile-scraper'||!Number.isFinite(prior[0].capUsd)||prior[0].capUsd<=0||prior[0].capUsd>1.3)refuse();
 const known=Number.isFinite(prior[0].costUsd)&&prior[0].costUsd>=0&&prior[0].costUsd<=prior[0].capUsd,unknown=known?0:prior[0].capUsd,priorCost=known?prior[0].costUsd:0;
 if((prior[0].costUsd!==undefined&&!known)||cp.profileContinuation.unconfirmedCostCeilingUsd!==unknown||cp.profileContinuation.priorKnownCostUsd!==priorCost)refuse();
 const expected:[string,string][]=[['acquire','completed'],['profiles','started'],['profile-setup','completed'],['profile-finish','completed'],...runs.map((_:any,i:number):[string,string]=>[`profile-batch-${i}`,'completed']),...Array.from({length:n+(boundary?0:1)},(_,i):[string,string]=>[String(i),i===n?'started':'completed'])];
 if(cp.profileRepair){const repair=cp.profileRepair;if(repair.dispatch!=='confirmed'||repair.workflowId!==`live-profile-repair-${row.id}`||!Number.isInteger(repair.batch)||repair.batch<0||repair.batch>=runs.length)refuse();expected.push([`profile-readback-${repair.batch}`,'completed']);}
 if(cp.profileFormatRecovery){const retry=cp.profileFormatRecovery,discarded=cp.discardedProfileRuns;if(retry.dispatch!=='confirmed'||retry.workflowId!==`live-profile-format-${row.id}-${retry.batch}`||!Number.isInteger(retry.batch)||retry.batch<0||retry.batch>=runs.length||!Array.isArray(discarded)||discarded.length!==1)refuse();for(const r of discarded)if(r.actor!=='apify/instagram-profile-scraper'||r.cleanup!=='deleted'||!Number.isFinite(r.costUsd)||r.costUsd<0||r.costUsd>r.capUsd||r.capUsd!==runs[retry.batch].capUsd)refuse();expected.push([`profile-retry-${retry.batch}`,'completed']);}else if(cp.discardedProfileRuns)refuse();
 if(boundary){
  const resume=cp.aiContinuation,retries=cp.aiRetries??[];
  if(!resume||resume.dispatch!=='confirmed'||!Number.isInteger(resume.index)||resume.index<0||resume.index>=n||resume.workflowId!==`live-ai-${row.id}-${resume.index}`||resume.priorResponse?.costAccounted!==true||!Array.isArray(retries)||new Set(retries).size!==retries.length||retries.some((i:any)=>!Number.isInteger(i)||i<0||i>=n))refuse();
  expected.push([`ai-resume-${resume.index}`,'completed']);
  for(const index of retries)if(index!==resume.index)expected.push([`ai-retry-${index}`,'completed']);
 }
 if(operations.length!==expected.length||expected.some(([key,state])=>!operations.some(op=>op.key===key&&op.state===state)))refuse();
 const retryCurrent=!boundary&&retryablePending(pending),estimatedYen=aiRemainingEstimate(cp,n,boundary?EXPANDED_AI_OUTPUT_TOKENS:retryCurrent?AI_RETRY_OUTPUT_TOKENS:0,RECOVERY_AI_INPUT_TOKENS);
 if(estimatedYen>row.ceiling_yen)throw Error('ANALYSIS_ESTIMATE_LIMIT');
 const review=createHash('sha256').update(JSON.stringify(canonical({version:boundary?'clean-analysis-boundary-1':'compact-ai-continuation-1',id:row.id,url:row.url,period:row.period,ceilingYen:row.ceiling_yen,checkpoint:cp,operations:operations.map(op=>({key:op.key,state:op.state})).sort((a,b)=>a.key.localeCompare(b.key))}))).digest('hex');
 return {kind:boundary?'remaining' as const:'ai' as const,index:n,retryCurrent,completedPeople:n,savedProfiles:inputs.filter((p:any)=>!p.unavailable).length,people:cp.names.length,estimatedYen,ceilingYen:row.ceiling_yen,unconfirmedCostCeilingUsd:unknown,priorKnownCostUsd:priorCost,review};
}
