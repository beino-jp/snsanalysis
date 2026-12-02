import { randomUUID } from 'node:crypto';
import { transaction, query } from '../db';
import { z } from 'zod';
import { validateUrl } from '../jobs';
import {campaignBrief} from '../../domain/live-campaign';
import {AVAILABLE_LIKES_SCOPE,isEngagementScope} from './engagement-plan';
import {estimateLive,requireEstimateWithinLimit} from './estimate';
import {isSmallSample,SAMPLE_RESERVATION_YEN} from '../../domain/live-sample';
export const LIVE_CEILING_YEN = 300;
export const liveRequest = z.object({url:z.string().max(500),requestKey:z.string().uuid(),confirmed:z.literal(true).optional(),campaignBrief:campaignBrief.optional(),scopeMode:z.enum(['comments','comments_and_likes','available_likes']).optional(),sampleSize:z.literal(200).optional()}).refine(input=>input.sampleSize===undefined||input.scopeMode===AVAILABLE_LIKES_SCOPE,'SAMPLE_SCOPE_INVALID');
const budgetPeriod=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
export async function expandedBudgetReady(){
  const row=(await query("SELECT pg_get_constraintdef(c.oid) AS definition FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname='public' AND r.relname='live_analyses' AND c.conname='live_analyses_ceiling_yen_check' AND c.convalidated=true"))[0];
  return typeof row?.definition==='string'&&/ceiling_yen\s*<=\s*3000\b/.test(row.definition);
}
export async function canReserveLive(amount=LIVE_CEILING_YEN){
  const {monthly}=liveLimits();
  const ledger=(await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[budgetPeriod()]))[0];
  // Advisory only; admission still checks under a lock immediately before starting.
  return Number(ledger?.spent_yen??0)+Number(ledger?.reserved_yen??0)+amount<=monthly;
}
export function liveLimits() {
  const monthly = Number(process.env.LIVE_MONTHLY_API_BUDGET_YEN);
  if (process.env.DEMO_AUTH !== 'false' || (process.env.SESSION_SECRET?.length??0)<32 || process.env.LIVE_ANALYSIS_ENABLED !== 'true' || !Number.isInteger(monthly) || monthly < 300 || monthly > 15000) throw Error('LIVE_DISABLED');
  if ((process.env.OPENAI_MODEL ?? 'gpt-4.1-mini') !== 'gpt-4.1-mini' || Number(process.env.OPENAI_INPUT_USD_PER_MILLION) !== 0.4 || Number(process.env.OPENAI_OUTPUT_USD_PER_MILLION) !== 1.6) throw Error('PRICING_REVIEW_REQUIRED');
  if (!process.env.APIFY_TOKEN || !process.env.OPENAI_API_KEY) throw Error('LIVE_DISABLED');
  return {monthly};
}
export function liveUrl(value:string){
  const url=validateUrl(value);
  if (!new URL(url).pathname.startsWith('/p/')) throw Error('POST_URL_REQUIRED');
  return url;
}
export async function reserveLive(owner:string,input:z.infer<typeof liveRequest>) {
  const {monthly}=liveLimits(),url=liveUrl(input.url);
  const expanded=input.scopeMode===AVAILABLE_LIKES_SCOPE,small=isSmallSample(input.sampleSize),ceiling=small?SAMPLE_RESERVATION_YEN:expanded?3000:LIVE_CEILING_YEN;
  if(small&&!expanded)throw Error('SAMPLE_SCOPE_INVALID');
  if(expanded&&!await expandedBudgetReady())throw Error('EXPANDED_SETUP_REQUIRED');
  const estimate=estimateLive(url,isEngagementScope(input.scopeMode),!!input.campaignBrief,expanded,input.sampleSize);
  requireEstimateWithinLimit(estimate);
  if(estimate>ceiling)throw Error('RESERVATION_TOO_SMALL');
  const email=owner.toLowerCase();
  const period=budgetPeriod();
  let result={id:'',created:false};
  await transaction(async q=>{
    await q('INSERT INTO live_budget_months(period) VALUES($1) ON CONFLICT DO NOTHING',[period]);
    const ledger=(await q('SELECT * FROM live_budget_months WHERE period=$1 FOR UPDATE',[period]))[0];
    const scope=input.scopeMode??'comments';
    const old=(await q("SELECT id,url,COALESCE(checkpoint->>'sampleSize',report->>'sampleSize','') AS sample,COALESCE(checkpoint->>'scopeMode',report->>'scopeMode','comments') AS scope,COALESCE(checkpoint->'campaign'->>'brief',report->'campaignAssessment'->>'brief','') AS brief FROM live_analyses WHERE owner_email=$1 AND request_key=$2",[email,input.requestKey]))[0];
    if(old){if(old.url!==url||old.scope!==scope||old.sample!==(small?'200':'')||old.brief!==(input.campaignBrief??''))throw Error('REQUEST_KEY_CONFLICT');result={id:old.id,created:false};return;}
    // liveView displays these results as completed. Pending billing retains the
    // old reservation, but must not silently turn a new request into the old run.
    const active=(await q(`SELECT id,COALESCE(checkpoint->>'sampleSize','') AS sample,COALESCE(checkpoint->>'scopeMode','comments') AS scope,COALESCE(checkpoint->'campaign'->>'brief','') AS brief
      FROM live_analyses WHERE owner_email=$1 AND url=$2 AND status NOT IN ('completed','cancelled')
      AND NOT COALESCE(status='manual_check_required' AND report @> '{"source":"server-analysis","analysisFinished":true,"billingPending":true}'::jsonb,false)
      LIMIT 1`,[email,url]))[0];
    if(active){if(active.scope!==scope||active.sample!==(small?'200':'')||active.brief!==(input.campaignBrief??''))throw Error('ANALYSIS_SCOPE_CONFLICT');result={id:active.id,created:false};return;}
    if(ledger.spent_yen+ledger.reserved_yen+ceiling>monthly)throw Error('MONTHLY_BUDGET_LIMIT');
    const id=randomUUID();
    await q('INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,checkpoint) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,email,input.requestKey,url,period,ceiling,JSON.stringify({...expanded?{executionVersion:2}:{},...small?{sampleSize:200}:{},...isEngagementScope(scope)?{scopeMode:scope}:{},...input.campaignBrief?{campaign:{brief:input.campaignBrief},estimatedYen:estimate}:{}})]);
    await q('UPDATE live_budget_months SET reserved_yen=reserved_yen+$2 WHERE period=$1',[period,ceiling]);
    result={id,created:true};
  });
  return result;
}
export async function settleLive(id:string,costUsd:number,report:unknown){
  if(!Number.isFinite(costUsd)||costUsd<0)throw Error('COST_UNKNOWN');
  const yen=Math.ceil(costUsd*300);
  await transaction(async q=>{
    const r=(await q('SELECT * FROM live_analyses WHERE id=$1 FOR UPDATE',[id]))[0];
    if(!r)throw Error('NOT_FOUND');
    if(r.actual_yen!==null||['cancelling','cancelled','cancel_check_required'].includes(r.status))return;
    await q('UPDATE live_budget_months SET reserved_yen=reserved_yen-$2,spent_yen=spent_yen+$3 WHERE period=$1',[r.period,r.ceiling_yen,yen]);
    await q("UPDATE live_analyses SET status=$2,actual_yen=$3,cost_usd=$4,report=$5,checkpoint='{}',completed_at=now() WHERE id=$1",[id,yen>r.ceiling_yen?'budget_stopped':'completed',yen,costUsd,JSON.stringify(report)]);
  });
}
export async function ownedLive(owner:string,id?:string){
  // Replay evidence is admin-only. Exclude it in SQL so a 50-result history
  // never transfers/loads fifty full private input snapshots into the Worker.
  return query(`SELECT id,url,status,ceiling_yen,actual_yen,cost_usd,report ? 'qualityReplay' AS has_replay,report-'qualityReplay' AS report,error,created_at,completed_at,COALESCE(jsonb_array_length(checkpoint->'names'),0) AS target_people,(SELECT count(*)::int FROM jsonb_array_elements(COALESCE(checkpoint->'profileInputs','[]'::jsonb)) AS p WHERE p->>'unavailable' IS DISTINCT FROM 'true') AS profiles_received,COALESCE(jsonb_array_length(checkpoint->'audience'->'people'),0) AS processed_people FROM live_analyses WHERE owner_email=$1 ${id?'AND id=$2':''} ORDER BY created_at DESC LIMIT 50`,id?[owner.toLowerCase(),id]:[owner.toLowerCase()]);
}
