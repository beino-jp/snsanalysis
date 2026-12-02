import {query} from '../db';
// Profiles/acquisition are immutable during analysis. Do not repeatedly encode or
// send that whole retained dataset for each AI response and each person.
export function analysisProgress(state:any){
 return {audience:state.audience,campaign:state.campaign,aiCostUsd:state.aiCostUsd,aiUsage:state.aiUsage,aiRetries:state.aiRetries,aiIssues:state.aiIssues,pendingResponse:state.pendingResponse};
}
export async function saveAnalysisProgress(id:string,state:any){
 // Merge only the current person's bounded evidence. Never re-encode the whole
 // immutable profile/replay dataset on every model response.
 const input=state.qualityInput;
 await query("UPDATE live_analyses SET checkpoint=(checkpoint-'pendingResponse')||$2::jsonb||CASE WHEN $3::jsonb IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('qualityInputs',COALESCE(checkpoint->'qualityInputs','{}'::jsonb)||$3::jsonb) END WHERE id=$1",[id,JSON.stringify(analysisProgress(state)),input?JSON.stringify({[input.username]:input}):null]);
}
