import {failureSnapshot} from './failure';
import {z} from 'zod';
import {campaignBrief,campaignPlan,ICE_CAMPAIGN_BRIEF} from '../../domain/live-campaign';
import {SAMPLE_RESERVATION_YEN,SAMPLE_SIZE} from '../../domain/live-sample';

const emptyList=z.array(z.never()).max(0);
const samplePreflight=z.object({
 executionVersion:z.literal(2),evidenceVersion:z.literal(2),scopeMode:z.literal('available_likes'),sampleSize:z.literal(SAMPLE_SIZE),
 startedAt:z.string().datetime(),status:z.literal('created'),runs:emptyList,comments:emptyList,likers:emptyList,
 audience:z.object({version:z.literal(1),source:z.literal('public-profile-text'),analyzedAt:z.string().datetime(),people:emptyList}).strict(),
 campaign:z.object({brief:campaignBrief,criteria:z.array(z.unknown()),people:emptyList}).strict().refine(plan=>campaignPlan.safeParse(plan).success).optional(),
 estimatedYen:z.number().int().positive().max(SAMPLE_RESERVATION_YEN).optional(),
 aiCostUsd:z.number().finite().nonnegative(),aiUsage:z.object({provider:z.literal('openai'),model:z.literal('gpt-4.1-mini'),calls:z.number().int().min(0).max(1)}).strict(),
 failure:z.object({stage:z.literal('acquire'),reason:z.literal('LIKERS_BUILD_REVIEW_REQUIRED'),recordedAt:z.string().datetime()}).strict(),
 workflowFailure:z.object({stage:z.literal('workflow'),step:z.literal('workflow'),reason:z.literal('WORKFLOW_STEP_FAILED'),recordedAt:z.string().datetime()}).strict().optional(),
}).strict().refine(cp=>{
 const hasPaidPlan=!!cp.campaign && cp.campaign.brief!==ICE_CAMPAIGN_BRIEF;
 return cp.aiUsage.calls===(hasPaidPlan?1:0) && (hasPaidPlan?cp.aiCostUsd>0 && cp.aiCostUsd*300<SAMPLE_RESERVATION_YEN:cp.aiCostUsd===0)
  && Boolean(cp.campaign)===(cp.estimatedYen!==undefined);
});

// Only reviewed checkpoint shapes prove that acquisition was never started.
// A missing/malformed journal is not evidence that a paid start did not happen.
export function recoverablePreflight(row:Record<string,any>,operations:Record<string,any>[]){
 const cp=row.checkpoint;
 const period=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
 if(row.period!==period)return false; // Do not carry an old month's reservation into a new budget period.
 if(row.status!=='manual_check_required'||row.actual_yen!==null||row.cost_usd!==null||row.report!==null||row.completed_at!==null)return false;
 if(row.ceiling_yen===SAMPLE_RESERVATION_YEN){
  return operations.length===1 && operations[0].key==='acquire' && operations[0].state==='started' && samplePreflight.safeParse(cp).success;
 }
 if(row.ceiling_yen!==300)return false;
 if(!cp||typeof cp!=='object'||Array.isArray(cp))return false;
 const fields=['startedAt','status','runs','comments','audience','aiCostUsd'];
 if(Object.hasOwn(cp,'failure')){
  const failure=cp.failure;
  if(!failure||typeof failure!=='object'||Array.isArray(failure)||Object.keys(failure).length!==2||!Object.hasOwn(failure,'stage')||!Object.hasOwn(failure,'reason')||failure.stage!=='acquire'||typeof failure.reason!=='string'||failureSnapshot(failure.stage,failure.reason).reason!==failure.reason)return false;
  fields.push('failure');
 }
 if(Object.keys(cp).length!==fields.length||Object.keys(cp).some(key=>!fields.includes(key)))return false;
 const audience=cp.audience;
 return cp.status==='created'&&typeof cp.startedAt==='string'&&Number.isFinite(Date.parse(cp.startedAt))
  &&Array.isArray(cp.runs)&&cp.runs.length===0&&Array.isArray(cp.comments)&&cp.comments.length===0&&cp.aiCostUsd===0
  &&audience?.version===1&&audience.source==='public-profile-text'&&typeof audience.analyzedAt==='string'&&Number.isFinite(Date.parse(audience.analyzedAt))
  &&Object.keys(audience).length===4&&Array.isArray(audience.people)&&audience.people.length===0
  &&operations.length===1&&operations[0].key==='acquire'&&operations[0].state==='started';
}
