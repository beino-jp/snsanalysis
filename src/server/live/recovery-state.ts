import {failureSnapshot} from './failure';
// Deliberately limited to the old, empty acquisition preflight checkpoint.
// A missing/malformed journal is not evidence that a paid start did not happen.
export function recoverablePreflight(row:Record<string,any>,operations:Record<string,any>[]){
 const cp=row.checkpoint;
 const period=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
 if(row.period!==period)return false; // Do not carry an old month's reservation into a new budget period.
 if(row.status!=='manual_check_required'||row.actual_yen!==null||row.cost_usd!==null||row.report!==null||row.completed_at!==null||row.ceiling_yen!==300)return false;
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
