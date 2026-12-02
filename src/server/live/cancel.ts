import {query, transaction} from '../db';
import {retainedCostCeiling} from './ai-budget';

export const cancellationStatuses = ['cancelling', 'cancelled', 'cancel_check_required'];
export const activeStatuses = ['queued', 'acquiring', 'profiles', 'analyzing'];
export class LiveCancellation extends Error {
  readonly interruptedKeys: string[] = [];
  constructor(){ super('LIVE_CANCELLED'); }
}

export async function checkLiveCancellation(id:string){
  const [row] = await query('SELECT status FROM live_analyses WHERE id=$1',[id]);
  if(!row) throw Error('NOT_FOUND');
  if(cancellationStatuses.includes(row.status)) throw new LiveCancellation();
}

// Caller holds the analysis row lock. An interrupted operation is safe to
// settle only when its provider boundary explicitly acknowledged the stop.
async function finalize(q:typeof query, row:Record<string,any>, acknowledgedKeys:readonly string[] = []){
  const cp = row.checkpoint;
  const pending = await q("SELECT key FROM live_operations WHERE analysis_id=$1 AND state='started'",[row.id]);
  const recovery = cp.profileContinuation ?? cp.profileQuotaRecovery ?? cp.acquisitionRecovery;
  const uncertain = pending.some(op=>!acknowledgedKeys.includes(op.key)) ||
    recovery?.unconfirmedCostCeilingUsd > 0 || (cp.pendingResponse && !cp.pendingResponse.costAccounted);
  let cost:number|null = null;
  if(!uncertain){
    try { cost = retainedCostCeiling({...cp,aiCostUsd:cp.aiCostUsd ?? 0}); }
    catch { /* Incomplete provider usage requires reconciliation. */ }
  }
  if(cost===null){
    await q("UPDATE live_analyses SET status='cancel_check_required', error='外部処理の終了状況と未確定の利用額を確認してください。' WHERE id=$1",[row.id]);
    return;
  }
  const yen = Math.ceil(cost*300);
  await q('UPDATE live_budget_months SET reserved_yen=reserved_yen-$2, spent_yen=spent_yen+$3 WHERE period=$1',[row.period,row.ceiling_yen,yen]);
  await q("UPDATE live_analyses SET status='cancelled',actual_yen=$2,cost_usd=$3,completed_at=now(),error=NULL,checkpoint=jsonb_strip_nulls(jsonb_build_object('scopeMode',checkpoint->'scopeMode','sampleSize',checkpoint->'sampleSize','campaign',jsonb_build_object('brief',checkpoint->'campaign'->'brief'))) WHERE id=$1",[row.id,yen,cost]);
}

export async function cancelOwnedLive(owner:string,id:string){
  await transaction(async q=>{
    const [row] = await q('SELECT * FROM live_analyses WHERE id=$1 AND owner_email=$2 FOR UPDATE',[id,owner.toLowerCase()]);
    if(!row) throw Error('NOT_FOUND');
    if(cancellationStatuses.includes(row.status)) return;
    if(!activeStatuses.includes(row.status)) throw Error('NOT_ACTIVE');
    const started = await q("SELECT 1 FROM live_operations WHERE analysis_id=$1 AND state='started' LIMIT 1",[id]);
    if(started.length) await q("UPDATE live_analyses SET status='cancelling' WHERE id=$1",[id]);
    else await finalize(q,row);
  });
}

// Called after the in-flight stage has unwound and its usage/cleanup was saved.
export async function finishCancellation(id:string, acknowledgedKeys:readonly string[] = []){
  let cancelled = false;
  await transaction(async q=>{
    const [row] = await q("SELECT * FROM live_analyses WHERE id=$1 AND status IN ('cancelling','cancelled','cancel_check_required') FOR UPDATE",[id]);
    cancelled = !!row;
    if(row?.status==='cancelling') await finalize(q,row,acknowledgedKeys);
  });
  return cancelled;
}
