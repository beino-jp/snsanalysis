import {EXPANDED_AI_OUTPUT_TOKENS} from './estimate';
export const AI_RETRY_OUTPUT_TOKENS=3200;
export function hasProfileText(profile:any){return !!profile&&!profile.unavailable&&(typeof profile.biography==='string'&&profile.biography.trim().length>0||typeof profile.selfDescription==='string'&&profile.selfDescription.trim().length>0||!profile.private&&Array.isArray(profile.latestPosts)&&profile.latestPosts.some((p:any)=>typeof p.caption==='string'&&p.caption.trim().length>0));}
export function retainedCostCeiling(state:any){
 const costs=[...(state.runs??[]),...(state.profileJournal?.runs??[]),...(state.discardedProfileRuns??[])].map((r:any)=>r.costUsd);
 const recovery=state.profileContinuation??state.profileQuotaRecovery??state.acquisitionRecovery;
 costs.push(state.aiCostUsd,recovery?.priorKnownCostUsd??0,recovery?.unconfirmedCostCeilingUsd??0);
 if(costs.some((n:any)=>!Number.isFinite(n)||n<0))throw Error('COST_UNKNOWN');
 return costs.reduce((sum:number,n:number)=>sum+n,0);
}
export function aiRemainingEstimate(state:any,index:number,outputTokens:number,inputTokens:number){
 const profiles=new Map((state.profileInputs??[]).map((p:any)=>[p.username,p]));
 // Cheap conservative presence check; do not rebuild every person's full prompt
 // and re-scan their captions on each possible AI retry.
 const commenters=new Set((state.evidenceVersion===2?state.comments??[]:[]).filter((c:any)=>typeof c.text==='string'&&c.text.trim()).map((c:any)=>c.username?.toLowerCase()));
 const hasText=(name:string)=>hasProfileText(profiles.get(name))||commenters.has(name);
 const remaining=(state.names??[]).slice(index+1).filter(hasText).length;
 const current=hasText(state.names[index])?(inputTokens*0.4+outputTokens*1.6)/1e6:0;
 const future=remaining*(inputTokens*0.4+EXPANDED_AI_OUTPUT_TOKENS*1.6)/1e6;
 return Math.ceil((retainedCostCeiling(state)+current+future)*300);
}
