import {query} from '../db';
// Profiles/acquisition are immutable during analysis. Do not repeatedly encode or
// send that whole retained dataset for each AI response and each person.
export function analysisProgress(state:any){
 return {audience:state.audience,campaign:state.campaign,aiCostUsd:state.aiCostUsd,aiUsage:state.aiUsage,aiRetries:state.aiRetries,aiIssues:state.aiIssues,pendingResponse:state.pendingResponse};
}
export async function saveAnalysisProgress(id:string,state:any){
 await query("UPDATE live_analyses SET checkpoint=(checkpoint-'pendingResponse')||$2::jsonb WHERE id=$1",[id,JSON.stringify(analysisProgress(state))]);
}
