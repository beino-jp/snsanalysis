import {expect,it} from 'vitest';
import {randomUUID} from 'node:crypto';
import {engagementPlan} from '../src/server/live/engagement-plan';
import {estimateLive} from '../src/server/live/estimate';
import {liveRequest} from '../src/server/live/budget';
import {liveAudienceCount} from '../src/server/live/workflow-count';
import {mergeEngagements} from '../src/domain/engagements';
const url='https://www.instagram.com/p/FIXTURE_ONLY/';
it('uses 180 liker results and up to 20 comments to cap combined people at 200, with bounded costs',()=>{
 const plan=engagementPlan(url,true,200),likes=plan.steps.at(-1)!;
 expect(likes).toMatchObject({limit:180,cap:0.254,input:{resultsLimit:180}});expect(plan.maxChargeUsd).toBe(0.354);expect(plan.budgetYen).toBe(700);
 expect(estimateLive(url,true,true,true,200)).toBe(610);expect(estimateLive(url,true,true,true)).toBe(2989);
 const commenters=Array.from({length:20},(_,i)=>({username:`comment_${i}`})),likers=Array.from({length:180},(_,i)=>({username:`like_${i}`}));
 const members=mergeEngagements(commenters,likers,'poster',undefined,200);expect(members.names).toHaveLength(200);expect(members.comments).toHaveLength(20);expect(members.likes).toHaveLength(180);
 expect(mergeEngagements(commenters,[...commenters,...likers.slice(0,160)],'poster',undefined,200).names).toHaveLength(180);
 expect(()=>liveAudienceCount({status:'analyzing',checkpoint:{scopeMode:'available_likes',sampleSize:200,names:Array(201).fill('fixture')}})).toThrow('ANALYSIS_AUDIENCE_INVALID');
});
it('rejects malformed sizes and sample sizes on legacy scopes',()=>{
 const base={url,requestKey:randomUUID(),scopeMode:'available_likes'};
 expect(liveRequest.parse({...base,sampleSize:200}).sampleSize).toBe(200);
 for(const sampleSize of [0,199,201,1000,'200',null])expect(liveRequest.safeParse({...base,sampleSize}).success).toBe(false);
 expect(liveRequest.safeParse({...base,scopeMode:'comments',sampleSize:200}).success).toBe(false);
});
