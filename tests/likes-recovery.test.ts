import {expect,it,vi} from 'vitest';
import {likesRecoveryPlan,verifyDeletedLikerRun} from '../src/server/live/likes-recovery';
import {stoppedLikersFixture} from './fixtures/likes-recovery';
import {mergeEngagements} from '../src/domain/engagements';
import {retainedCostCeiling} from '../src/server/live/ai-budget';
it('includes the full unknown prior cap, 1000 new likes and every remaining profile/AI within the original reservation',()=>{
 const {row,operations}=stoppedLikersFixture(),before=JSON.stringify(row),plan=likesRecoveryPlan(row,operations);
 expect(plan).toMatchObject({savedCommentPeople:10,maxPeople:1010,estimatedYen:2962,ceilingYen:3000,unconfirmedCostCeilingUsd:1.32});
 expect(JSON.stringify(row)).toBe(before);expect(JSON.stringify(plan)).not.toContain('comment_fixture_');
 expect(retainedCostCeiling({runs:[{costUsd:0.1}],aiCostUsd:0.02,acquisitionRecovery:{unconfirmedCostCeilingUsd:1.32,priorKnownCostUsd:0}})).toBeCloseTo(1.44);
});
it.each(['not-deleted','missing-id','output-saved','nontransient','known-cost','profiles-started','pending-ai','wrong-period','wrong-intent','changed-comments','unknown-recovery','wrong-audience'])('refuses unaudited or advanced state: %s',kind=>{
 const {row,operations}=stoppedLikersFixture(),r:any=row,cp:any=row.checkpoint;
 if(kind==='not-deleted')cp.runs[2].cleanup='manual_cleanup_required';if(kind==='missing-id')delete cp.runs[2].runId;
 if(kind==='output-saved')cp.likers=[{username:'saved'}];if(kind==='nontransient')cp.failure.reason='PROVIDER_HTTP_403';
 if(kind==='known-cost')cp.runs[2].costUsd=0.1;if(kind==='profiles-started')cp.profileJournal={runs:[]};if(kind==='pending-ai')cp.pendingResponse={content:'fixture'};
 if(kind==='wrong-period')r.period='2000-01';if(kind==='wrong-intent')operations[0].state='completed';if(kind==='changed-comments')cp.comments.pop();
 if(kind==='unknown-recovery')cp.profileQuotaRecovery={};if(kind==='wrong-audience')cp.audience.version=2;
 expect(()=>likesRecoveryPlan(r,operations)).toThrow();
});
it('rejects a full prior cost plus maximum remaining allowance when it would exceed 3000, rather than clearing budget',()=>{
 const {row,operations}=stoppedLikersFixture(),cp:any=row.checkpoint;
 cp.comments=Array.from({length:20},(_,i)=>({username:`fixture_${i}`,userId:String(100+i),text:'fixture'}));cp.names=mergeEngagements(cp.comments,[],cp.postOwner,cp.postOwnerId,1020).names;
 cp.runs[1].summary={commentRecords:20,uniqueCommenters:20};cp.runs[0].costUsd=0.01;cp.runs[1].costUsd=0.09;
 expect(()=>likesRecoveryPlan(row,operations)).toThrow('ANALYSIS_ESTIMATE_LIMIT');
});
it('accepts only a proven absent original run; an authorization error never proves deletion',async()=>{
 const get=vi.fn().mockResolvedValue(undefined),reader={run:vi.fn(()=>({get}))};await expect(verifyDeletedLikerRun(reader,'fixture')).resolves.toBeUndefined();
 get.mockResolvedValueOnce({status:'RUNNING'});await expect(verifyDeletedLikerRun(reader,'fixture')).rejects.toThrow('LIKES_PRIOR_RUN_UNCONFIRMED');
 const forbidden=Object.assign(Error('private'),{statusCode:403});get.mockRejectedValueOnce(forbidden);await expect(verifyDeletedLikerRun(reader,'fixture')).rejects.toBe(forbidden);
 get.mockRejectedValueOnce(Object.assign(Error('not found'),{statusCode:404}));await expect(verifyDeletedLikerRun(reader,'fixture')).resolves.toBeUndefined();
});
