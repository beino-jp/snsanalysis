import {expect,it,vi} from 'vitest';
import {engagementPlan} from '../src/server/live/engagement-plan';
import {validatePricing,validateBuild,summarize,executeProbe} from '../scripts/lib/instagram-probe.mjs';
const plan=engagementPlan('https://www.instagram.com/p/FIXTURE_ONLY/');
const step=plan.steps[2];
const actor={pricingInfos:[{startedAt:'2026-01-01',pricingModel:'PAY_PER_EVENT',pricingPerEvent:{actorChargeEvents:{'apify-actor-start':{eventPriceUsd:0.0005},processing:{eventPriceUsd:0.001},result:{eventTieredPricingUsd:{FREE:{tieredEventPriceUsd:0.0013}}}}}}]};
const build={buildNumber:'1.0.27',inputSchema:JSON.stringify({properties:{posts:{type:'array'},resultsLimit:{type:'integer',minimum:1,maximum:1000}}}),actorDefinition:{storages:{dataset:{fields:{properties:{userId:{type:'string'},username:{type:['string','null']},sourceShortcode:{type:'string'}}}}}}};
it('pins the reviewed liker build, bounds all three charge events, and rejects schema or price changes',()=>{
 expect(step.input).toEqual({posts:['https://www.instagram.com/p/FIXTURE_ONLY/'],resultsLimit:20});
 expect(validatePricing(actor,step)).toBeTruthy();expect(validateBuild(build,step)).toBe('1.0.27');
 const price=structuredClone(actor);price.pricingInfos[0].pricingPerEvent.actorChargeEvents.processing.eventPriceUsd=0.01;
 expect(()=>validatePricing(price,step)).toThrow('LIKERS_PRICING_CHANGED');
 const extra=structuredClone(actor);Object.assign(extra.pricingInfos[0].pricingPerEvent.actorChargeEvents,{extra:{eventPriceUsd:0}});
 expect(()=>validatePricing(extra,step)).toThrow();expect(()=>validateBuild({...build,buildNumber:'1.0.28'},step)).toThrow();
 expect(()=>validateBuild({...build,inputSchema:'{}'},step)).toThrow();
});
it('validates liker identifiers and duplicates without keeping profile images or names in the journal',()=>{
 expect(summarize([{userId:'123',username:null,sourceShortcode:'FIXTURE_ONLY'}],'likes')).toEqual({likerRecords:1});
 expect(()=>summarize([{userId:'123',username:'bad/name',sourceShortcode:'FIXTURE_ONLY'}],'likes')).toThrow();
 expect(()=>summarize([{userId:'123',username:'ok',sourceShortcode:'FIXTURE_ONLY'},{userId:'123',username:'ok',sourceShortcode:'FIXTURE_ONLY'}],'likes')).toThrow('LIKERS_DUPLICATE_OUTPUT');
});
function clientFor(items:any[]){
 const start=vi.fn(async()=>({id:'fixture-run',status:'SUCCEEDED',pricingInfo:{pricingModel:'PAY_PER_EVENT'},usageTotalUsd:0.003,defaultDatasetId:'fixture-data',defaultKeyValueStoreId:'fixture-kv',defaultRequestQueueId:'fixture-queue'}));
 const removed:string[]=[];
 const run={id:'fixture-run',status:'SUCCEEDED',defaultDatasetId:'fixture-data',defaultKeyValueStoreId:'fixture-kv',defaultRequestQueueId:'fixture-queue'};
 const storage=(name:string)=>({delete:async()=>{removed.push(name);}});
 return {start,removed,client:{actor:()=>({get:async()=>actor,defaultBuild:async()=>({get:async()=>build}),start}),run:()=>({get:async()=>run,waitForFinish:async()=>run,delete:async()=>{removed.push('run');}}),dataset:()=>({...storage('dataset'),listItems:async()=>({total:items.length,items})}),keyValueStore:()=>storage('kv'),requestQueue:()=>storage('queue')}};
}
it('starts the capped pinned run once and removes all run storage, and rejects another post before saving its identities',async()=>{
 const row={userId:'123',username:'fixture_person',sourceShortcode:'FIXTURE_ONLY',fullName:'not retained',profilePicUrl:'not retained'};
 const fake=clientFor([row]),journal:any={runs:[]};
 await executeProbe(fake.client,{...plan,steps:[step]},journal,async()=>{});
 expect(fake.start).toHaveBeenCalledExactlyOnceWith(step.input,{build:'1.0.27',maxTotalChargeUsd:0.05,timeout:120,memory:512});
 expect(fake.removed).toEqual(['dataset','kv','queue','run']);expect(JSON.stringify(journal)).not.toContain('fixture_person');expect(JSON.stringify(journal)).not.toContain('not retained');
 const wrong=clientFor([{...row,sourceShortcode:'OTHER_POST'}]),saved=vi.fn();
 await expect(executeProbe(wrong.client,{...plan,steps:[step]},{runs:[]},async()=>{},saved)).rejects.toThrow('LIKERS_SOURCE_MISMATCH');expect(saved).not.toHaveBeenCalled();expect(wrong.removed).toContain('kv');
});
it('preflights the liker contract before starting the post or comment actors',async()=>{
 const start=vi.fn(),legacyPrice={pricingInfos:[{startedAt:'2020-01-01',pricingModel:'PAY_PER_EVENT',pricingPerEvent:{actorChargeEvents:{result:{eventPriceUsd:0.0001}}}}]};
 const legacyBuild={buildNumber:'fixture',inputSchema:JSON.stringify({properties:{directUrls:{},resultsLimit:{},resultsType:{enum:['details']},includeNestedComments:{}}})};
 const client={actor:(name:string)=>({get:async()=>name===step.actor?actor:legacyPrice,defaultBuild:async()=>({get:async()=>name===step.actor?{...build,buildNumber:'1.0.28'}:legacyBuild}),start})};
 await expect(executeProbe(client,plan,{runs:[]},async()=>{})).rejects.toThrow('LIKERS_BUILD_REVIEW_REQUIRED');expect(start).not.toHaveBeenCalled();
});
it('rejects an oversized delivered page even when the provider total header understates it',async()=>{
 const rows=Array.from({length:21},(_,index)=>({userId:String(index+1),username:`fixture_${index}`,sourceShortcode:'FIXTURE_ONLY'}));
 const fake=clientFor(rows),original=fake.client.dataset;
 fake.client.dataset=()=>({...original(),listItems:async()=>({total:0,items:rows})});
 const saveIdentities=vi.fn();
 await expect(executeProbe(fake.client,{...plan,steps:[step]},{runs:[]},async()=>{},saveIdentities)).rejects.toThrow('取得件数が上限を超えたため停止');
 expect(saveIdentities).not.toHaveBeenCalled();expect(fake.removed).toContain('dataset');
});
it('expands only the reviewed available-list limit to 1000 with a matching bounded fee',()=>{
 const expanded=engagementPlan('https://www.instagram.com/p/FIXTURE_ONLY/',true),large=expanded.steps[2];
 expect(large.limit).toBe(1000);expect(large.cap).toBe(1.32);expect(expanded.maxChargeUsd).toBe(1.42);
 expect(validatePricing(actor,large)).toBeTruthy();expect(validateBuild(build,large)).toBe('1.0.27');
 expect(()=>validateBuild(build,{...large,limit:1001,input:{...large.input,resultsLimit:1001}})).toThrow();
 expect(()=>validateBuild(build,{...large,limit:21,input:{...large.input,resultsLimit:21}})).toThrow();
});
it('preflights and starts the bounded 180-liker step with its pinned build and charge ceiling',async()=>{
 const sample=engagementPlan('https://www.instagram.com/p/FIXTURE_ONLY/',true,200);
 const likes=sample.steps[2],fake=clientFor([]);
 await executeProbe(fake.client,{...sample,steps:[likes]},{runs:[]},async()=>{});
 expect(fake.start).toHaveBeenCalledExactlyOnceWith({...step.input,resultsLimit:180},{build:'1.0.27',maxTotalChargeUsd:0.254,timeout:120,memory:512});
 for(const limit of [179,181,200])expect(()=>validateBuild(build,{...likes,limit,input:{...likes.input,resultsLimit:limit}})).toThrow('LIKERS_BUILD_REVIEW_REQUIRED');
});
