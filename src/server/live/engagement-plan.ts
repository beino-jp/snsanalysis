import {probePlan} from '../../../scripts/lib/instagram-probe.mjs';
export const ENGAGEMENT_SCOPE='comments_and_likes' as const;
export const MAX_ENGAGEMENT_PEOPLE=40;
export function engagementPlan(url:string){
 const plan=probePlan(url);
 return {...plan,maxChargeUsd:0.15,steps:[...plan.steps,{key:'likes',actor:'lance_api/instagram-likers-scraper',limit:20,cap:0.05,input:{posts:[plan.url],resultsLimit:20}}]};
}
