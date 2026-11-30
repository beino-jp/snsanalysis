import {engagementPlan} from './engagement-plan';
import {probePlan} from '../../../scripts/lib/instagram-probe.mjs';
export const ANALYSIS_ESTIMATE_LIMIT_YEN=3000;
export const AI_MAX_INPUT_TOKENS=20000;
export const AI_MAX_OUTPUT_TOKENS=2400;
// Conservative upper estimate: all Actor charge caps, every person's maximum
// token allowance, one brief-planning call, and the existing 300 JPY/USD margin.
export function estimateLive(url:string,combined:boolean,withCampaign:boolean){
 const people=combined?40:20;
 const acquisition=(combined?engagementPlan(url):probePlan(url)).maxChargeUsd;
 const profiles=combined?0.12:0.1;
 const ai=(AI_MAX_INPUT_TOKENS*0.4+AI_MAX_OUTPUT_TOKENS*1.6)/1e6;
 return Math.ceil((acquisition+profiles+ai*(people+(withCampaign?1:0)))*300);
}
export function requireEstimateWithinLimit(estimate:number){
 if(!Number.isFinite(estimate)||estimate<0)throw Error('ESTIMATE_UNAVAILABLE');
 if(estimate>ANALYSIS_ESTIMATE_LIMIT_YEN)throw Error('ANALYSIS_ESTIMATE_LIMIT');
}
