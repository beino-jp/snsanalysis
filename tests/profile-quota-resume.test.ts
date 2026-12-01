import {expect,it,vi} from 'vitest';
import {stoppedQuotaFixture} from './fixtures/profile-quota';
import {profileQuotaPlan,profileQuotaCandidate,auditProfileQuota} from '../src/server/live/profile-quota-resume';
import {profileQuotaRange} from '../src/server/live/workflow-count';
import {orchestrateProfiles} from '../src/server/live/orchestrate';
const client=(items:any[]=[])=>({user:()=>({get:vi.fn(async()=>({id:'fixture-account',isPaying:true,plan:{isEnabled:true}})),limits:vi.fn(async()=>({limits:{maxMonthlyUsageUsd:19},current:{monthlyUsageUsd:5}}))}),runs:vi.fn(()=>({list:vi.fn(async()=>({items,offset:0,count:items.length,total:items.length}))}))});
it('plans the actual-shaped 408-person stop, retaining 19 valid profiles, all 20 saved slots and the missing-start cap',()=>{
 const {row,operations}=stoppedQuotaFixture(),before=JSON.stringify(row),plan=profileQuotaPlan(row,operations);
 expect(plan).toMatchObject({batch:1,people:408,savedProfiles:19,completedSlots:20,remainingProfiles:388,retryPeople:20,unconfirmedCostCeilingUsd:0.052});expect(plan.estimatedYen).toBeLessThanOrEqual(3000);expect(JSON.stringify(row)).toBe(before);
});
it.each(['runId','cost','failure','slots','operation','recovery','wrong-month','report','summary'])('refuses ambiguous or changed checkpoint data: %s',kind=>{
 const {row,operations}=stoppedQuotaFixture(),cp=row.checkpoint;
 if(kind==='runId')cp.profileJournal.runs[1].runId='fixture-existing';if(kind==='cost')cp.profileJournal.runs[0].costUsd=1;
 if(kind==='failure')cp.failure.reason='PROVIDER_REQUEST_TIMEOUT';if(kind==='slots')cp.profileInputs.pop();if(kind==='operation')operations.pop();if(kind==='recovery')cp.profileQuotaRecovery={};if(kind==='wrong-month')row.period='1900-01';if(kind==='report')row.report={};if(kind==='summary')cp.profileJournal.runs[0].summary.validProfileRecords=20;
 expect(profileQuotaCandidate(row,operations)).toBeNull();
});
it('inspects paid-account limits and the bounded run list without any write capability',async()=>{
 const {row,operations}=stoppedQuotaFixture(),plan=profileQuotaPlan(row,operations),provider=client();
 const proof=await auditProfileQuota(plan,provider);expect(proof).toMatchObject({paidPlanVerified:true,noRunObserved:true});expect(proof.accountHash).toMatch(/^[a-f0-9]{64}$/);expect(provider.runs).toHaveBeenCalledTimes(1);
 await expect(auditProfileQuota(plan,client([{id:'any-existing-run'}]))).rejects.toThrow('PROFILE_QUOTA_RUN_UNCONFIRMED');
 await expect(auditProfileQuota(plan,{...provider,user:()=>({get:async()=>({isPaying:false}),limits:async()=>({})})})).rejects.toThrow('PROFILE_QUOTA_ACCOUNT_LIMIT');
 await expect(auditProfileQuota(plan,provider,Date.parse(plan.windowEnd)-1)).rejects.toThrow('PROFILE_QUOTA_AUDIT_WAIT');
});
it('refuses incomplete or failed account/run-list audits',async()=>{
 const {row,operations}=stoppedQuotaFixture(),plan=profileQuotaPlan(row,operations),base=client();
 for(const page of [{items:[],offset:0,count:0,total:1},{items:[],count:0,total:0},null])await expect(auditProfileQuota(plan,{...base,runs:()=>({list:async()=>page})})).rejects.toThrow('PROFILE_QUOTA_RUN_UNCONFIRMED');
 await expect(auditProfileQuota(plan,{...base,runs:()=>({list:async()=>{throw Object.assign(Error('private SDK body'),{statusCode:403});}})})).rejects.toMatchObject({stage:'runs',reason:'HTTP_403'});
 await expect(auditProfileQuota(plan,{...base,user:()=>({get:async()=>({id:'fixture',isPaying:true,plan:{isEnabled:true}}),limits:async()=>({limits:{maxMonthlyUsageUsd:19},current:{monthlyUsageUsd:18.99}})})})).rejects.toThrow('PROFILE_QUOTA_ACCOUNT_LIMIT');
});
it('starts at the failed profile batch and stays below the workflow step limit even at 1020 people',async()=>{
 const {row}=stoppedQuotaFixture();row.status='queued';row.checkpoint.profileQuotaRecovery={batch:1,dispatch:'confirmed'};row.checkpoint.profileJournal.runs.pop();
 expect(profileQuotaRange(row,1)).toEqual({startBatch:1,people:408});expect(()=>profileQuotaRange(row,0)).toThrow();
 const stages:any[]=[],names:string[]=[],step={do:async(name:string,options:any,fn:()=>Promise<any>)=>{expect(options.retries.limit).toBe(0);names.push(name);return fn();}};
 await orchestrateProfiles(step,async s=>{stages.push(s);},{startBatch:1,people:1020});
 expect(names.length+1).toBeLessThanOrEqual(1024);expect(stages[0]).toBe('profile-batch-1');expect(stages).not.toContain('acquire');expect(stages).not.toContain('profile-setup');expect(stages).not.toContain('profile-batch-0');expect(stages.filter(s=>typeof s==='number')).toHaveLength(1020);expect(stages.at(-1)).toBe('finish');
});
