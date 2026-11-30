import {expect,it} from 'vitest';
import {continuationPlan} from '../src/server/live/continuation';
import {stoppedRetryFixture} from './fixtures/profile-retry';
it('keeps 495 saved profiles and budgets one replacement batch, including the deleted run charge, without reducing 1009 targets',()=>{
 const {row,operations}=stoppedRetryFixture(),plan=continuationPlan(row,operations);
 expect(plan).toMatchObject({kind:'retry',batch:26,retryPeople:20,people:1009,savedProfiles:495,ceilingYen:3000,unconfirmedCostCeilingUsd:1.3});expect(plan.estimatedYen).toBeLessThanOrEqual(3000);
 const changed=structuredClone(row);changed.checkpoint.profileJournal.runs[26].costUsd=0;
 const free=continuationPlan(changed,operations);expect(plan.estimatedYen).toBeGreaterThan(free.estimatedYen);
});
it.each(['already-requested','missing-profile','duplicate','unknown-cost','undeleted','wrong-stage','paid-ai','lost-dispatch','missing-intent'])('refuses %s before any new provider operation',mode=>{
 const {row,operations}=stoppedRetryFixture(),cp=row.checkpoint;
 if(mode==='already-requested')cp.profileFormatRecovery={dispatch:'unknown'};
 if(mode==='missing-profile')cp.profileInputs.pop();
 if(mode==='duplicate')cp.profileInputs[1]=cp.profileInputs[0];
 if(mode==='unknown-cost')delete cp.profileJournal.runs[26].costUsd;
 if(mode==='undeleted')cp.profileJournal.runs[26].cleanup='pending';
 if(mode==='wrong-stage')cp.failure.stage='finish';
 if(mode==='paid-ai')cp.aiCostUsd=0.1;
 if(mode==='lost-dispatch')cp.profileRepair.dispatch='unknown';
 if(mode==='missing-intent')operations.pop();
 expect(()=>continuationPlan(row,operations)).toThrow('CONTINUATION_UNAVAILABLE');
});
