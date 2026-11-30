import {expect,it,vi} from 'vitest';
import {profileReadbackPlan,readbackProfiles} from '../src/server/live/profile-readback';
import {continuationPlan} from '../src/server/live/continuation';
import {stoppedReadbackFixture} from './fixtures/profile-readback';
function fake(){
 const {row}=stoppedReadbackFixture(),entry=row.checkpoint.profileJournal.runs[2],names=row.checkpoint.names.slice(40,60);
 const run={id:entry.runId,status:'SUCCEEDED',usageTotalUsd:0.0494,pricingInfo:{pricingModel:'PAY_PER_EVENT'},defaultDatasetId:'fixture-dataset'},page={total:19,items:names.slice(0,19).map((username:string)=>({username,biography:'fixture'}))};
 const deleted=vi.fn(async()=>{}),persist=vi.fn(async(_items:any[])=>{}),save=vi.fn(async()=>{}),get=vi.fn(async()=>run),read=vi.fn(async()=>page);
 const client={run:()=>({get,delete:deleted}),dataset:()=>({listItems:read,delete:deleted})};
 return {row,entry,names,run,page,client,deleted,persist,save,read};
}
it('offers one readback for the stopped page, keeping the full target count and original reservation',()=>{
 const {row,operations}=stoppedReadbackFixture(),plan=continuationPlan(row,operations);
 expect(plan).toMatchObject({kind:'readback',batch:2,people:1009,savedProfiles:38,ceilingYen:3000,unconfirmedCostCeilingUsd:1.3});expect(plan.estimatedYen).toBeLessThanOrEqual(3000);
 const subset={id:row.id,url:row.url,period:row.period,ceiling_yen:row.ceiling_yen,status:row.status,actual_yen:null,cost_usd:null,report:null,completed_at:null,checkpoint:row.checkpoint};
 expect(profileReadbackPlan(subset,operations).review).toBe(plan.review);
});
it.each(['already-requested','wrong-count','duplicate-profile','wrong-cost','unknown-start','wrong-phase','extra-intent'])('rejects %s rather than deleting evidence or starting another run',mode=>{
 const {row,operations}=stoppedReadbackFixture(),cp=row.checkpoint;
 if(mode==='already-requested')cp.profileRepair={dispatch:'unknown'};
 if(mode==='wrong-count')cp.profileInputs.pop();
 if(mode==='duplicate-profile')cp.profileInputs[1]=cp.profileInputs[0];
 if(mode==='wrong-cost')cp.profileJournal.runs[2].costUsd=1;
 if(mode==='unknown-start')cp.profileJournal.runs[2].status='READY';
 if(mode==='wrong-phase')cp.profileJournal.runs[2].phase='waiting';
 if(mode==='extra-intent')operations.push({key:'0',state:'started'});
 expect(()=>profileReadbackPlan(row,operations)).toThrow();
});
it('reads the successful existing run once, persists its inputs before deleting its external copy, and never starts an actor',async()=>{
 const f=fake();f.deleted.mockImplementation(async()=>{expect(f.persist).toHaveBeenCalledTimes(1);});
 await readbackProfiles(f.client,f.entry,f.names,f.persist,f.save);
 expect(f.read).toHaveBeenCalledTimes(1);expect(f.persist).toHaveBeenCalledWith(f.page.items);expect(f.deleted).toHaveBeenCalledTimes(2);expect(f.entry).toMatchObject({status:'verified',cleanup:'deleted'});
});
it.each(['fee','identity','count','status','persist'])('preserves external data when %s is not verified',async mode=>{
 const f=fake();
 if(mode==='fee')f.run.usageTotalUsd=0.1;
 if(mode==='identity')f.page.items[0].username='foreign_fixture';
 if(mode==='count')f.page.total=18;
 if(mode==='status')f.run.status='FAILED';
 if(mode==='persist')f.persist.mockRejectedValue(Error('fixture-save-failed'));
 await expect(readbackProfiles(f.client,f.entry,f.names,f.persist,f.save)).rejects.toThrow();expect(f.deleted).not.toHaveBeenCalled();
});
