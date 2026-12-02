import {query,transaction} from '../db';
import {liveLimits} from './budget';
import {recoverablePreflight} from './recovery-state';

export interface RecoveryWorkflow {
 get(id:string):Promise<{status():Promise<{status:string}>}>;
 create(input:{id:string;params:{id:string;mode?:'remaining'|'profiles'|'likes';startIndex?:number;startBatch?:number}}):Promise<unknown>;
}
export async function recoverLivePreflight(owner:string,id:string,binding:RecoveryWorkflow){
 const {monthly}=liveLimits();
 const email=owner.toLowerCase();
 const row=(await query('SELECT * FROM live_analyses WHERE id=$1 AND owner_email=$2',[id,email]))[0];
 if(!row)throw Error('RECOVERY_UNAVAILABLE');
 // Never repeat create after a lost response or let double-clicks create another Workflow.
 if(row.checkpoint?.recovery)throw Error('RECOVERY_ALREADY_REQUESTED');
 const operations=await query('SELECT key,state FROM live_operations WHERE analysis_id=$1',[id]);
 if(!recoverablePreflight(row,operations))throw Error('RECOVERY_UNAVAILABLE');
 const old=await (await binding.get(`live-${id}`)).status();
 if(!['errored','terminated'].includes(old.status))throw Error('RECOVERY_WORKFLOW_NOT_STOPPED');

 const workflowId=`live-recovery-${id}`;
 await transaction(async q=>{
  // Match the reservation lock order used by initial admission. Do not change its balances.
  const ledger=(await q('SELECT * FROM live_budget_months WHERE period=$1 FOR UPDATE',[row.period]))[0];
  const locked=(await q('SELECT * FROM live_analyses WHERE id=$1 AND owner_email=$2 FOR UPDATE',[id,email]))[0];
  const ops=await q('SELECT key,state FROM live_operations WHERE analysis_id=$1 FOR UPDATE',[id]);
  if(!locked||!recoverablePreflight(locked,ops)||!ledger||ledger.reserved_yen<locked.ceiling_yen||ledger.spent_yen+ledger.reserved_yen>monthly)throw Error('RECOVERY_UNAVAILABLE');
  // Preserve the original preflight intent. Only the proven-unstarted acquisition gets a new intent.
  await q("UPDATE live_operations SET key='preflight-before-recovery' WHERE analysis_id=$1 AND key='acquire'",[id]);
  const checkpoint={...locked.checkpoint,recovery:{workflowId,sourceStatus:old.status,requestedAt:new Date().toISOString(),dispatch:'requested'}};
  if(checkpoint.sampleSize===200){
   checkpoint.recovery={...checkpoint.recovery,priorFailure:checkpoint.failure,priorWorkflowFailure:checkpoint.workflowFailure};
   delete checkpoint.failure;
   delete checkpoint.workflowFailure;
  }
  await q("UPDATE live_analyses SET status='queued',error=NULL,checkpoint=$2 WHERE id=$1",[id,JSON.stringify(checkpoint)]);
 });
 try{
  // A fresh instance runs the deployed fix; restarting the old instance can retain its old code.
  await binding.create({id:workflowId,params:{id}});
 }catch{
  // It may already be running. Do not stop it, release the reservation, or retry create.
  await query("UPDATE live_analyses SET checkpoint=jsonb_set(checkpoint,'{recovery,dispatch}',to_jsonb('unknown'::text)),error=CASE WHEN status='queued' THEN $2 ELSE error END WHERE id=$1 AND checkpoint->'recovery'->>'workflowId'=$3",[id,'再開の開始確認が必要です。再操作せず管理者へお問い合わせください。',workflowId]);
  throw Error('RECOVERY_DISPATCH_UNCONFIRMED');
 }
 await query("UPDATE live_analyses SET checkpoint=jsonb_set(checkpoint,'{recovery,dispatch}',to_jsonb('confirmed'::text)) WHERE id=$1 AND checkpoint->'recovery'->>'workflowId'=$2",[id,workflowId]);
 return {id};
}
