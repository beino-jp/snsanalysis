import {probePlan} from '../../../scripts/lib/instagram-probe.mjs';
import {isSmallSample,SAMPLE_LIKERS,SAMPLE_LIKES_CAP_USD,SAMPLE_RESERVATION_YEN} from '../../domain/live-sample';
export const ENGAGEMENT_SCOPE='comments_and_likes' as const;
export const MAX_ENGAGEMENT_PEOPLE=40;
export const AVAILABLE_LIKES_SCOPE='available_likes' as const;
export const MAX_AVAILABLE_LIKERS=1000;
export const MAX_AVAILABLE_PEOPLE=1020;
export const isEngagementScope=(scope:unknown)=>scope===ENGAGEMENT_SCOPE||scope===AVAILABLE_LIKES_SCOPE;
export function engagementPlan(url:string,expanded=false,sampleSize?:200){
 const plan=probePlan(url);
 const small=expanded&&isSmallSample(sampleSize),limit=small?SAMPLE_LIKERS:expanded?MAX_AVAILABLE_LIKERS:20,cap=small?SAMPLE_LIKES_CAP_USD:expanded?1.32:0.05;
 return {...plan,budgetYen:small?SAMPLE_RESERVATION_YEN:expanded?3000:300,maxChargeUsd:small?0.354:expanded?1.42:0.15,steps:[...plan.steps,{key:'likes',actor:'lance_api/instagram-likers-scraper',limit,cap,input:{posts:[plan.url],resultsLimit:limit}}]};
}
