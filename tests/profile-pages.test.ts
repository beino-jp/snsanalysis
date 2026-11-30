import {expect,it,vi} from 'vitest';
import {executeProbe} from '../scripts/lib/instagram-probe.mjs';
const step={key:'profiles',actor:'apify/instagram-profile-scraper',limit:500,cap:1.3,input:{usernames:Array.from({length:500},(_,i)=>`fixture_${i}`),includeAboutSection:false}};
const plan={budgetYen:3000,maxChargeUsd:1.3,conversionCeiling:200,feesMultiplier:1.5,steps:[step]};
function fixture(mode='success'){
 const run={id:'fixture-run',status:mode==='timeout'?'TIMED-OUT':'SUCCEEDED',usageTotalUsd:1.2,pricingInfo:{pricingModel:'PAY_PER_EVENT'},defaultDatasetId:'fixture-data'};
 const start=vi.fn(async()=>run),deleted:string[]=[],read=vi.fn(async({offset,limit}:any)=>({total:mode==='overflow'?501:500,items:mode==='empty'&&offset===100?[]:Array.from({length:limit},(_,i)=>({username:`fixture_${mode==='duplicate'&&offset===20?i:mode==='unknown'?9999:offset+i}`,metadata:'NOT_RETAINED'.repeat(200)}))}));
 return {start,deleted,read,client:{actor:()=>({get:async()=>({pricingInfos:[{startedAt:'2020-01-01',pricingModel:'PAY_PER_EVENT',pricingPerEvent:{actorChargeEvents:{profile:{eventPriceUsd:0.0026},'about-account':{eventPriceUsd:0.007}}}}]}),defaultBuild:async()=>({get:async()=>({buildNumber:'fixture-only',inputSchema:JSON.stringify({properties:{usernames:{},includeAboutSection:{type:'boolean'}}})})}),start}),run:()=>({get:async()=>run,waitForFinish:async()=>run,delete:async()=>{deleted.push('run');}}),dataset:()=>({listItems:read,delete:async()=>{deleted.push('dataset');}})}};
}
it('reads 500 profiles in bounded pages and persists each page before reading the next, with only one paid start',async()=>{
 const f=fixture(),journal:any={runs:[]},saved:string[]=[],pages:number[]=[];
 f.read.mockImplementation(async({offset,limit}:any)=>{expect(saved).toHaveLength(offset);expect(limit).toBeLessThanOrEqual(20);return {total:500,items:Array.from({length:limit},(_,i)=>({username:`fixture_${offset+i}`,metadata:'NOT_RETAINED'}))};});
 await executeProbe(f.client,plan,journal,async()=>{},async(key:string,items:any[])=>{expect(key).toBe('profiles');pages.push(items.length);saved.push(...items.map(p=>p.username));});
 expect(pages).toEqual(Array(25).fill(20));expect(saved).toHaveLength(500);expect(f.start).toHaveBeenCalledTimes(1);expect(f.deleted).toEqual(['dataset','run']);
 expect(journal.runs[0]).toMatchObject({status:'verified',phase:'verified',summary:{profileRecords:500},datasetTotal:500,costUsd:1.2,cleanup:'deleted'});
 expect(JSON.stringify(journal)).not.toContain('NOT_RETAINED');
});
it.each(['empty','overflow','duplicate','unknown'])('fails closed on %s pagination without retrying or starting another batch',async mode=>{
 const f=fixture(mode),journal:any={runs:[]},saved:string[]=[];
 await expect(executeProbe(f.client,plan,journal,async()=>{},async(_:string,items:any[])=>{saved.push(...items.map(p=>p.username));})).rejects.toThrow();
 expect(f.start).toHaveBeenCalledTimes(1);expect(saved).toHaveLength(mode==='empty'?100:mode==='duplicate'?20:0);
 expect(journal.runs[0]).toMatchObject({status:'SUCCEEDED',costUsd:1.2,cleanup:'retained_for_recovery',failureReason:mode==='overflow'?'ACTOR_RECORD_LIMIT':mode==='unknown'?'PROFILE_OUTPUT_INVALID':'PROFILE_PAGINATION_INVALID'});
});
it('retains the terminal status and reported charge when an actor times out, without treating it as successful acquisition',async()=>{
 const f=fixture('timeout'),journal:any={runs:[]};
 await expect(executeProbe(f.client,plan,journal,async()=>{})).rejects.toThrow('Actorが成功しませんでした');
 expect(journal.runs[0]).toMatchObject({status:'TIMED-OUT',costUsd:1.2,failureReason:'ACTOR_NOT_SUCCEEDED',cleanup:'deleted'});
 expect(f.read).not.toHaveBeenCalled();expect(f.start).toHaveBeenCalledTimes(1);
});
it('retains a successful external profile dataset when local persistence fails, without a second start or deleting the recovery source',async()=>{
 const f=fixture(),journal:any={runs:[]};
 await expect(executeProbe(f.client,plan,journal,async()=>{},async()=>{throw Object.assign(Error('fixture-persistence-error'),{code:'22P02'});})).rejects.toMatchObject({code:'22P02'});
 expect(f.start).toHaveBeenCalledTimes(1);expect(f.deleted).toEqual([]);
 expect(journal.runs[0]).toMatchObject({status:'SUCCEEDED',phase:'saving',cleanup:'retained_for_recovery',costUsd:1.2});
});
