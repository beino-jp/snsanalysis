import {expect,it,vi} from 'vitest';
import {profileRecords} from '../scripts/lib/profile-records.mjs';
import {executeProbe} from '../scripts/lib/instagram-probe.mjs';
import {profileInputs} from '../src/server/live/profile-text';
import {personPrompt} from '../src/server/live/person-prompt';
it('keeps named profiles and treats documented item errors, null usernames and missing results as unavailable without guessing identities',()=>{
 const rows=[{username:'a',biography:'本人の公開記述'},{inputUrl:'https://www.instagram.com/b/',username:null,error:'not_found',errorDescription:'PRIVATE_PROVIDER_BODY'},{error:'not_found'},{inputUrl:'https://www.instagram.com/d/',username:null,biography:'MUST_NOT_USE'}];
 const page=profileRecords(rows,['a','b','c','d','e']);
 expect(page.summary).toEqual({profileRecords:4,validProfileRecords:1,unavailableProfiles:4,unidentifiedErrorRecords:1,unidentifiedRecords:1});
 expect(page.items.find((r:any)=>r.username==='a')?.biography).toBe('本人の公開記述');
 for(const name of ['b','c','d','e'])expect(page.items.find((r:any)=>r.username===name)).toMatchObject({unavailable:true,private:false,biography:'',latestPosts:[]});
 expect(JSON.stringify(page.items)).not.toMatch(/PRIVATE_PROVIDER_BODY|MUST_NOT_USE/);
 const inputs=profileInputs(page.items,true);
 expect(personPrompt({profileInputs:inputs},'b').texts).toEqual([]);expect(personPrompt({profileInputs:inputs},'b').privateAccount).toBe(false);
});
it.each([
 [{username:'foreign'}],
 [{username:'foreign',error:'not_found'}],
 [{username:'a',inputUrl:'https://foreign.example.test/a/'}],
].map(items=>({items})))('rejects output from unrelated sources: $items',({items})=>{
 expect(()=>profileRecords(items,['a','b'])).toThrow('PROFILE_OUTPUT_INVALID');
});
it('continues valid users through incomplete or null records without assigning the unidentified rows by order',()=>{
 const page=profileRecords([{username:'a',biography:'公開本文'},{},null,{username:null}],['a','b','c','d']);
 expect(page.summary).toMatchObject({validProfileRecords:1,unavailableProfiles:3,unidentifiedRecords:3});
 expect(page.items.find((p:any)=>p.username==='a')?.biography).toBe('公開本文');
 for(const name of ['b','c','d'])expect(page.items.find((p:any)=>p.username===name)).toMatchObject({unavailable:true,biography:''});
 expect(()=>profileRecords({},['a'])).toThrow('PROFILE_OUTPUT_INVALID');
});
it('does not create missing entries for each legacy large-run page',()=>{
 const page=profileRecords([{username:'a'},{error:'not_found'}],['a','b','c'],{complete:false});
 expect(page.items).toHaveLength(1);expect(page.items[0].username).toBe('a');
});
it('does not attribute a renamed or conflicting profile to the requested user, and treats duplicates as unavailable',()=>{
 const changed=profileRecords([{username:'renamed',inputUrl:'https://www.instagram.com/a/',biography:'MUST_NOT_USE'},{username:'b',biography:'valid'}],['a','b']);
 expect(changed.items.find((r:any)=>r.username==='a')).toMatchObject({unavailable:true,biography:''});expect(changed.summary.validProfileRecords).toBe(1);
 const duplicates=profileRecords([{username:'a',biography:'MUST_NOT_USE'},{username:'a',biography:'OTHER'}],['a','b']);
 expect(duplicates.summary.unavailableProfiles).toBe(2);expect(JSON.stringify(duplicates.items)).not.toContain('MUST_NOT_USE');
});
it('never uses profile text from an error row even when error details have a different representation',()=>{
 for(const error of [true,{type:'not_found'},'not_found']){
  const page=profileRecords([{username:'a',error,biography:'MUST_NOT_USE'}],['a']);
  expect(page.summary.validProfileRecords).toBe(0);expect(JSON.stringify(page.items)).not.toContain('MUST_NOT_USE');
 }
 expect(profileRecords([{username:'a',requestErrorMessages:['PRIVATE_ERROR'],biography:'MUST_NOT_USE'}],['a']).items[0]).toMatchObject({unavailable:true,biography:''});
});
it('persists usable profiles and unavailable outcomes from one successful Actor before deleting its external copy despite a differing source total',async()=>{
 const names=Array.from({length:20},(_,i)=>`fixture_${i}`),start=vi.fn(),deleted=vi.fn(async()=>{}),onItems=vi.fn(async(_key:string,items:any[])=>{expect(items).toHaveLength(20);expect(items.filter(p=>p.unavailable)).toHaveLength(7);});
 const run={id:'fixture-only-run',status:'SUCCEEDED',pricingInfo:{pricingModel:'PAY_PER_EVENT'},usageTotalUsd:0.0364,defaultDatasetId:'fixture-only-dataset'};start.mockResolvedValue(run);
 const items=[...names.slice(0,13).map(username=>({username})),...names.slice(13,19).map(n=>({inputUrl:`https://www.instagram.com/${n}/`,error:'not_found'}))];
 const client={actor:()=>({get:async()=>({pricingInfos:[{startedAt:'2020-01-01',pricingModel:'PAY_PER_EVENT',pricingPerEvent:{actorChargeEvents:{profile:{eventPriceUsd:0.0026},'about-account':{eventPriceUsd:0.007}}}}]}),defaultBuild:async()=>({get:async()=>({buildNumber:'fixture-only',inputSchema:JSON.stringify({properties:{usernames:{},includeAboutSection:{type:'boolean'}}})})}),start}),dataset:()=>({listItems:async()=>({total:17,items}),delete:async()=>{expect(onItems).toHaveBeenCalledTimes(1);await deleted();}}),run:()=>({get:async()=>run,waitForFinish:async()=>run,delete:deleted})};
 const journal:any={runs:[]};
 await executeProbe(client,{budgetYen:3000,maxChargeUsd:0.052,conversionCeiling:200,feesMultiplier:1.5,steps:[{key:'profiles',actor:'apify/instagram-profile-scraper',limit:20,cap:0.052,input:{usernames:names,includeAboutSection:false}}]},journal,async()=>{},onItems);
 expect(start).toHaveBeenCalledTimes(1);expect(deleted).toHaveBeenCalledTimes(2);expect(journal.runs[0]).toMatchObject({status:'verified',cleanup:'deleted',datasetTotal:17,summary:{profileRecords:19,validProfileRecords:13,unavailableProfiles:7}});
});
