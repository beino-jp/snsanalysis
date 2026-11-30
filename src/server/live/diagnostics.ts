import {query} from '../db';
import {recoverablePreflight} from './recovery-state';
const list=(value:unknown):any[]=>Array.isArray(value)?value:[];
const state=(value:unknown)=>['queued','acquiring','profiles','analyzing','completed','manual_check_required','budget_stopped'].includes(String(value))?String(value):'unknown';
export function diagnosticSnapshot(row:Record<string,any>,operations:Record<string,any>[]){
 const checkpoint=row.checkpoint??{};
 const runs=list(checkpoint.runs),profiles=list(checkpoint.profileJournal?.runs);
 return {
  id:row.id,status:state(row.status),createdAt:row.created_at,ceilingYen:row.ceiling_yen,actualYen:row.actual_yen,
  acquireState:['created','ready','completed','manual_check_required'].includes(checkpoint.status)?checkpoint.status:'unknown',
  acquisitionRecords:runs.length,acquisitionRunIds:runs.filter(run=>typeof run?.runId==='string'&&run.runId.length>0).length,
  profileRecords:profiles.length,profileRunIds:profiles.filter(run=>typeof run?.runId==='string'&&run.runId.length>0).length,
  analyzedPeople:list(row.status==='completed'?row.report?.audience?.people:checkpoint.audience?.people).length,pendingAiResponse:!!checkpoint.pendingResponse,
  canRecover:recoverablePreflight(row,operations),
  recoveryState:['requested','confirmed','unknown'].includes(checkpoint.recovery?.dispatch)?checkpoint.recovery.dispatch:null,
  operations:operations.filter(op=>['acquire','profiles','preflight-before-recovery'].includes(op.key)||(/^\d{1,4}$/.test(op.key)&&Number(op.key)<1020)).map(op=>({stage:op.key,state:['started','completed'].includes(op.state)?op.state:'unknown'})),
 };
}
export async function latestLiveDiagnostic(owner:string){
 const row=(await query('SELECT id,status,created_at,period,ceiling_yen,actual_yen,cost_usd,report,completed_at,checkpoint FROM live_analyses WHERE owner_email=$1 ORDER BY created_at DESC LIMIT 1',[owner.toLowerCase()]))[0];
 if(!row)return null;
 const operations=await query('SELECT key,state FROM live_operations WHERE analysis_id=$1 ORDER BY key',[row.id]);
 return diagnosticSnapshot(row,operations);
}
