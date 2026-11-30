import {expect,it} from 'vitest';
import {continuationPlan} from '../src/server/live/continuation';
import {diagnosticSnapshot} from '../src/server/live/diagnostics';
import {stoppedAiFixture} from './fixtures/ai-continuation';
it('preserves 959 profiles and 144 judgments, quotes only remaining AI within the original budget',()=>{
 const {row,operations}=stoppedAiFixture(),plan=continuationPlan(row,operations);
 expect(plan).toMatchObject({kind:'ai',index:144,completedPeople:144,savedProfiles:959,retryCurrent:true,people:1009,ceilingYen:3000,unconfirmedCostCeilingUsd:1.3});expect(plan.estimatedYen).toBeLessThan(3000);
 expect(diagnosticSnapshot(row,operations).continuation).toEqual(plan);
 expect(diagnosticSnapshot(row,operations).aiResponse).toEqual({finishReason:'unknown',costAccounted:null,refused:null,outputLimit:null});
});
it.each(['already-started','future-intent','missing-intent','missing-profile','missing-charge','ambiguous-charge','wrong-stage','unfinished-profile','duplicate-profile','wrong-audience','unconfirmed-cleanup','over-budget','lost-dispatch'])('rejects %s before dispatch',mode=>{
 const {row,operations}=stoppedAiFixture(),cp=row.checkpoint;
 if(mode==='already-started')cp.aiContinuation={dispatch:'unknown'};
 if(mode==='future-intent')operations.push({key:'145',state:'started'});
 if(mode==='missing-intent')operations.pop();
 if(mode==='missing-profile')cp.profileInputs.pop();
 if(mode==='missing-charge')delete cp.aiCostUsd;
 if(mode==='ambiguous-charge')cp.pendingResponse.costAccounted=false;
 if(mode==='wrong-stage')cp.failure.stage='145';
 if(mode==='unfinished-profile')cp.profileJournal.runs[50].status='SUCCEEDED';
 if(mode==='duplicate-profile')cp.profileInputs[1]=cp.profileInputs[0];
 if(mode==='wrong-audience')cp.audience.people[0].username='other_fixture';
 if(mode==='unconfirmed-cleanup')cp.profileJournal.runs[0].cleanup='pending';
 if(mode==='over-budget')cp.aiCostUsd=12;
 if(mode==='lost-dispatch')cp.profileFormatRecovery.dispatch='unknown';
 expect(()=>continuationPlan(row,operations)).toThrow();
});
it.each([null,'I cannot help with that request.'])('does not retry a legacy empty or refusal-like response (%s)',content=>{
 const {row,operations}=stoppedAiFixture();row.checkpoint.pendingResponse.content=content;
 expect(continuationPlan(row,operations)).toMatchObject({kind:'ai',retryCurrent:false});
});
