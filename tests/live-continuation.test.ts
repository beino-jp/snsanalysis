import {mergeEngagements} from '../src/domain/engagements';
import {expect,it} from 'vitest';
import {continuationPlan,continuationPreview} from '../src/server/live/continuation';
import {stoppedAudienceFixture,stoppedOperations} from './fixtures/continuation';
it('quotes continuation of 1009 saved identities including the full uncertain previous cap, without claiming an actual fee',()=>{
 const row=stoppedAudienceFixture(),before=JSON.stringify(row),plan=continuationPlan(row,stoppedOperations);
 expect(plan).toMatchObject({people:1009,batches:51,ceilingYen:3000,unconfirmedCostCeilingUsd:1.3,priorKnownCostUsd:0});expect(plan.estimatedYen).toBe(2953);expect(plan.review).toMatch(/^[a-f0-9]{64}$/);expect(JSON.stringify(row)).toBe(before);
 expect(JSON.stringify(plan)).not.toMatch(/fixture_owner|like_0|comment_0|prior-run|example.test|CONTINUATION_FIXTURE/);
});
it('requires complete saved acquisition, no saved or pending AI, proof of external cleanup, the same month and the original paid intents',()=>{
 const base=stoppedAudienceFixture();
 for(const patch of [{period:'2000-01'},{ceiling_yen:300},{report:{}},{actual_yen:0},{cost_usd:0},{completed_at:new Date()},{status:'profiles'}])expect(continuationPreview({...base,...patch},stoppedOperations)).toBeNull();
 for(const patch of [{pendingResponse:{}},{profileInputs:[{}]},{audience:{people:[{}]}},{profileContinuation:{}},{executionVersion:2},{recovery:{}},{names:['other']},{runs:[]},{campaign:{}}])expect(continuationPreview({...base,checkpoint:{...base.checkpoint,...patch}},stoppedOperations)).toBeNull();
 for(const patch of [{cleanup:'pending'},{status:'verified'},{capUsd:1.31},{costUsd:NaN}])expect(continuationPreview({...base,checkpoint:{...base.checkpoint,profileJournal:{runs:[{...base.checkpoint.profileJournal.runs[0],...patch}]}}},stoppedOperations)).toBeNull();
 expect(continuationPreview(base,stoppedOperations.slice(0,1))).toBeNull();expect(continuationPreview(base,[...stoppedOperations,{key:'0',state:'started'}])).toBeNull();
});
it('does not admit a larger estimate by reducing the people or inventing a zero previous fee',()=>{
 const row=stoppedAudienceFixture() as any;
 row.checkpoint.campaign.brief+='fixture';
 const plan=continuationPlan(row,stoppedOperations);expect(plan.people).toBe(1009);expect(plan.unconfirmedCostCeilingUsd).toBe(1.3);
 row.checkpoint.aiCostUsd=100;expect(continuationPreview(row,stoppedOperations)).toBeNull();
});

it('rejects a full 1020-person continuation when the conservative total exceeds 3000, preserving the original scope',()=>{
 const row=stoppedAudienceFixture() as any;
 row.checkpoint.comments=Array.from({length:20},(_,i)=>({username:'distinct_'+i,userId:String(10000+i),text:'fixture'}));
 row.checkpoint.names=mergeEngagements(row.checkpoint.comments,row.checkpoint.likers,'fixture_owner','1',1020).names;
 row.checkpoint.runs[0].costUsd=0.01;row.checkpoint.runs[1].costUsd=0.09;row.checkpoint.runs[1].summary={commentRecords:20,uniqueCommenters:20};row.checkpoint.runs[2].costUsd=1.32;
 expect(()=>continuationPlan(row,stoppedOperations)).toThrow('ANALYSIS_ESTIMATE_LIMIT');expect(row.checkpoint.names).toHaveLength(1020);
});
