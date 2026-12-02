import {expect,it} from 'vitest';
import {publicSources} from '../src/server/live/public-sources';
import {profileInputs} from '../src/server/live/profile-text';
import {personPrompt} from '../src/server/live/person-prompt';
import {qualityReplay,reviewQuality} from '../src/server/live/quality-review';
import {aiRemainingEstimate} from '../src/server/live/ai-budget';
import {liveView} from '../src/server/live/view';
const reference='2026-11-30T00:00:00.000Z';
const unknown={value:'不明' as const,confidence:0,reason:'fixture',evidence:[]};
const person={username:'fixture',status:'analyzed' as const,gender:unknown,age:unknown,interests:[],description:''};
const state=()=>({evidenceVersion:2,names:['fixture'],startedAt:reference,scopeMode:'available_likes',profileInputs:profileInputs([{username:'fixture',private:true,fullName:'PRIVATE_NAME｜30代女性',biography:'公開自己紹介',latestPosts:[{caption:'PRIVATE_POST'}]}],true),comments:[{username:'fixture',text:'私は30歳です。',publishedAt:reference},{username:'someone_else',text:'OTHER_COMMENT',publishedAt:reference}]});
it('uses only the matched person’s own public comments including a private/unavailable profile, with dates and shared limits',()=>{
 const current=state(),prompt=personPrompt(current,'fixture');
 expect(prompt.sources).toContainEqual({field:'comment',text:'私は30歳です。',publishedAt:reference});
 expect(JSON.stringify(prompt)).not.toMatch(/PRIVATE_POST|PRIVATE_NAME|OTHER_COMMENT/);
 expect(publicSources({...current,evidenceVersion:undefined,profileInputs:[]},'fixture').texts).toEqual([]);
 const unavailable=publicSources({...current,profileInputs:[{username:'fixture',unavailable:true}]},'fixture');expect(unavailable.sources.map(s=>s.field)).toEqual(['comment']);
 const previous=JSON.stringify(current);for(let i=0;i<30;i++){
  const p=publicSources({...current,profileInputs:profileInputs([{username:'fixture',biography:'紹介。'.repeat(500),latestPosts:Array.from({length:20},()=>({caption:'公開投稿。'.repeat(300)}))}],true),comments:[{username:'fixture',text:'私は30歳です。'.repeat(i+1),publishedAt:reference}]},'fixture');
  expect(p.sources.length).toBeLessThanOrEqual(21);expect(p.sources.reduce((n,s)=>n+s.text.length,0)).toBeLessThanOrEqual(1500);
 }
 expect(JSON.stringify(current)).toBe(previous);
});
it('reserves future AI token costs for people with comment-only evidence',()=>{
 const current={evidenceVersion:2,names:['fixture','next_fixture'],profileInputs:[],comments:[{username:'next_fixture',text:'私は25歳です。'}],runs:[],aiCostUsd:0};
 expect(aiRemainingEstimate(current,0,1600,5000)).toBeGreaterThan(aiRemainingEstimate({...current,comments:[]},0,1600,5000));
});
it('replays the exact bounded input without provider calls, mutations, identifiers or evidence in customer/diagnostic outputs',()=>{
 const current=state(),input=publicSources(current,'fixture'),replay=qualityReplay({...current,qualityInputs:{fixture:{username:'fixture',private:input.privateAccount,sources:input.sources}}})!,report={qualityReplay:replay,audience:{people:[person]}};
 expect(qualityReplay(current)).toBeUndefined();
 expect(replay.people[0].sources).toEqual(personPrompt(current,'fixture').sources);
 const before=JSON.stringify(report),review=reviewQuality(report);
 expect(review).toMatchObject({people:1,previousGender:0,previousAge:0,reviewedGender:1,reviewedAge:1,changed:1,withComments:1});
 expect(JSON.stringify(report)).toBe(before);
 expect(JSON.stringify(review)).not.toMatch(/fixture|PRIVATE|私は|evidence|sources|username/);
 expect(JSON.stringify(liveView({report}))).not.toMatch(/qualityReplay|fixture|PRIVATE|私は|sources/);
 expect(reviewQuality({audience:report.audience})).toBeNull();
 for(const invalid of [{...replay,people:[replay.people[0],replay.people[0]]},{...replay,people:[{...replay.people[0],username:'other'}]},{...replay,people:[{...replay.people[0],sources:[{field:'post',text:'PRIVATE_POST',publishedAt:reference}]}]},{...replay,people:[{...replay.people[0],sources:[{field:'biography',text:'x'.repeat(1501),publishedAt:null}]}]}])expect(reviewQuality({...report,qualityReplay:invalid})).toBeNull();
});
