import {probePlan} from '../../../scripts/lib/instagram-probe.mjs';
export const ENGAGEMENT_SCOPE='comments_and_likes' as const;
export const MAX_ENGAGEMENT_PEOPLE=40;
export const AVAILABLE_LIKES_SCOPE='available_likes' as const;
export const MAX_AVAILABLE_LIKERS=1000;
export const MAX_AVAILABLE_PEOPLE=1020;
export const isEngagementScope=(scope:unknown)=>scope===ENGAGEMENT_SCOPE||scope===AVAILABLE_LIKES_SCOPE;
export function engagementPlan(url:string,expanded=false){
 const plan=probePlan(url);
 const limit=expanded?MAX_AVAILABLE_LIKERS:20,cap=expanded?1.32:0.05;
 return {...plan,budgetYen:expanded?3000:300,maxChargeUsd:expanded?1.42:0.15,steps:[...plan.steps,{key:'likes',actor:'lance_api/instagram-likers-scraper',limit,cap,input:{posts:[plan.url],resultsLimit:limit}}]};
}
