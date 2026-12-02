import {expect,it} from 'vitest';
import {liveView} from '../src/server/live/view';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import LiveAnalysis from '../src/components/live-analysis';
import {interestLabel} from '../src/domain/interest-label';
import LiveResults from '../src/components/live-results';
import {matchedAudienceRow} from './fixtures/matched-audience';
it('never sends individual identifiers, profile text or evidence in client results',()=>{
  const finding={value:'不明',confidence:0,reason:'private detail',evidence:['private quote']};
  const output=liveView({id:'test',checkpoint:{secret:'checkpoint-secret'},report:{audience:{people:[{username:'real-person',status:'analyzed',gender:finding,age:finding,interests:[{...finding,value:'旅行'}]}]}}});
  const text=JSON.stringify(output);
  for(const secret of ['real-person','private detail','private quote','checkpoint-secret'])expect(text).not.toContain(secret);
  expect(output.report?.gender).toEqual({'不明':1});expect(output.report?.interests).toEqual([{label:'旅行',count:1}]);
});
it('shows preparation state and campaign requirements without enabling paid execution',()=>{
  const html=renderToStaticMarkup(createElement(LiveAnalysis,{enabled:false}));
  expect(html).toContain('実データ分析は準備中');expect(html).toContain('disabled');expect(html).toContain('この案件で分析する');expect(html).toContain('広告案件の要件');expect(html).not.toContain('checkbox');
});
it('filters historical sensitive tags and recomputes people counts without changing stored records or cost',()=>{
 const unknown={value:'不明',confidence:0,reason:'不足',evidence:[]};
 const interest=(value:string)=>({value,confidence:1,reason:'公開記述',evidence:[value]});
 const person={username:'fixture_person',status:'analyzed',gender:unknown,age:unknown,description:'politics',interests:[interest('politics')]};
 const row={actual_yen:20,report:{audience:{people:[person,{...person,username:'fixture_other',interests:[interest('政治'),interest('旅行')]}]}}};
 const before=JSON.stringify(row),view=liveView(row);
 expect(view.report?.interestPeople).toBe(1);expect(view.report?.analyzedPeople).toBe(2);
 expect(view.report?.interests).toEqual([{label:'旅行',count:1}]);expect(row.actual_yen).toBe(20);expect(view).not.toHaveProperty('actualYen');
 expect(JSON.stringify(view)).not.toMatch(/politics|政治|fixture_person/);
 expect(JSON.stringify(row)).toBe(before);
});
it('groups display aliases per person and keeps unfamiliar categories without inventing translations',()=>{
 expect(interestLabel('__proto__')).toBe('__proto__');expect(interestLabel('constructor')).toBe('constructor');
 const unknown={value:'不明',confidence:0,reason:'不足',evidence:[]};
 const interest=(value:string)=>({value,confidence:0.8,reason:'記述',evidence:[value]});
 const person={username:'fixture',status:'analyzed',gender:unknown,age:unknown,description:'',interests:[interest(' DOG LOVERS '),interest('犬好き'),interest('cooking'),interest('custom hobby')]};
 const result=liveView({report:{audience:{people:[person,{...person,username:'fixture2',interests:[interest('dog lover'),interest('traveling in Kyoto')]}]}}});
 expect(result.report?.interestPeople).toBe(2);
 expect(result.report?.interests).toContainEqual({label:'犬好き',count:2});
 expect(result.report?.interests).toContainEqual({label:'料理',count:1});
 expect(result.report?.interests).toContainEqual({label:'京都旅行',count:1});
 expect(result.report?.interests).toContainEqual({label:'custom hobby',count:1});
 expect(result.report?.interests[0]).toEqual({label:'犬好き',count:2});
});
it('returns only persisted numeric progress, never checkpoint data, and bounds expanded totals',()=>{
 const row={status:'analyzing',target_people:1020,processed_people:300,checkpoint:{names:['PRIVATE_NAME'],pendingResponse:'PRIVATE_RESPONSE'}};
 expect(liveView(row).progress).toEqual({completed:300,total:1020});
 expect(JSON.stringify(liveView(row))).not.toMatch(/PRIVATE_NAME|PRIVATE_RESPONSE/);
 expect(liveView({...row,processed_people:1021}).progress).toBeUndefined();
 expect(liveView({...row,target_people:1021}).progress).toBeUndefined();
});

it('exposes persisted profile counts without identities and keeps them separate from AI progress',()=>{
 const view=liveView({status:'profiles',target_people:1009,profiles_received:40,processed_people:0,checkpoint:{names:['PRIVATE_USER']}});
 expect(view.profileProgress).toEqual({completed:40,total:1009});expect(view.progress).toEqual({completed:0,total:1009});expect(JSON.stringify(view)).not.toContain('PRIVATE_USER');
 expect(liveView({status:'profiles',target_people:1009,profiles_received:1010}).profileProgress).toBeUndefined();
});
it('shows aggregate retrieval gaps without treating unavailable users as private or inferring their demographics',()=>{
 const unknown={value:'不明',confidence:0,reason:'不足',evidence:[]};
 const report={displayedLikes:100,displayedComments:2,commentRecords:2,uniqueCommenters:2,profileCoverage:{requested:2,received:1,unavailable:1,privateData:'MUST_NOT_EXPOSE'},audience:{people:['fixture_a','fixture_b'].map(username=>({username,status:'insufficient',gender:unknown,age:unknown,interests:[],description:''}))}};
 const view=liveView({report});expect(view.report?.profileCoverage).toEqual({requested:2,received:1,unavailable:1});expect(view.report?.gender).toEqual({不明:2});expect(view.report?.privatePeople).toBe(0);
 const html=renderToStaticMarkup(createElement(LiveResults,{report:view.report!}));expect(html).toContain('全体のプロフィール取得結果');expect(html).toContain('未取得');expect(html).not.toMatch(/MUST_NOT_EXPOSE|fixture_a/);
 expect(liveView({report:{...report,profileCoverage:{requested:2,received:2,unavailable:1}}}).report?.profileCoverage).toBeUndefined();
});
it('shows AI response gaps separately from profile retrieval and excludes raw retry details',()=>{
 const unknown={value:'不明',confidence:0,reason:'不足',evidence:[]},report={displayedLikes:100,displayedComments:1,commentRecords:1,uniqueCommenters:1,aiQuality:{retried:1,incomplete:1,refused:0,privateDetail:'PRIVATE_AI'},audience:{people:[{username:'private_fixture',status:'insufficient',gender:unknown,age:unknown,interests:[],description:''}]}};
 const view=liveView({report});expect(view.report?.aiQuality).toEqual({retried:1,incomplete:1,refused:0});expect(JSON.stringify(view)).not.toMatch(/PRIVATE_AI|private_fixture/);
 const html=renderToStaticMarkup(createElement(LiveResults,{report:view.report!}));expect(html).toContain('AIの有効な応答を確認できなかった');
 expect(liveView({report:{...report,aiQuality:{retried:1,incomplete:1,refused:2}}}).report?.aiQuality).toBeUndefined();
});
it('joins actual campaign matches to audience features instead of assuming they are interest-tagged people',()=>{
 const row=matchedAudienceRow(),before=JSON.stringify(row),view=liveView(row),report=view.report!;
 expect(report.analyzedPeople).toBe(1009);expect(report.interestPeople).toBe(164);expect(report.campaign?.matchedPeople).toBe(41);
 expect(report.matchedAudience?.analyzedPeople).toBe(41);expect(report.matchedAudience?.interestPeople).toBe(24);expect(report.matchedAudience?.gender).toEqual({女性:1,不明:40});expect(report.gender).toEqual({女性:2,不明:1007});
 expect(report.matchedAudience?.interestGroups?.reduce((sum,g)=>sum+g.count,0)).toBe(24);
 expect(report.cohorts?.likes.matchedAudience?.analyzedPeople).toBe(41);expect(report.cohorts?.comments.matchedAudience?.analyzedPeople).toBe(6);expect(report.cohorts?.comments.matchedAudience?.interestPeople).toBe(6);
 expect(JSON.stringify(view)).not.toMatch(/private_fixture|PRIVATE_QUOTE|PRIVATE_REASON|PRIVATE_DESCRIPTION/);expect(JSON.stringify(row)).toBe(before);
});
it('does not invent a matched-person population for legacy assessments or a zero-match result',()=>{
 const row=matchedAudienceRow();delete (row.report as any).campaignAssessment;expect(liveView(row).report?.matchedAudience).toBeUndefined();
 const empty=matchedAudienceRow();for(const p of empty.report.campaignAssessment.people)for(const f of p.findings)f.status='unknown';
 expect(liveView(empty).report?.matchedAudience).toMatchObject({analyzedPeople:0,interestPeople:0,gender:{},age:{}});
});
it('exposes only validated aggregate source coverage and does not fabricate an audit for historical results',()=>{
 const row=matchedAudienceRow(),coverage={version:1,total:1009,private:400,privateWithText:250,publicWithText:450,publicWithoutText:100,unavailable:59,withPosts:200,audited:550,budgetLimited:40,PRIVATE_FIELD:'PRIVATE_BODY'};
 expect(liveView(row).report?.textCoverage).toBeUndefined();
 const view=liveView({...row,report:{...row.report,textCoverage:coverage}});
 expect(view.report?.textCoverage).toMatchObject({private:400,privateWithText:250,withPosts:200});expect(JSON.stringify(view)).not.toMatch(/PRIVATE_FIELD|PRIVATE_BODY/);
 for(const invalid of [{...coverage,total:10},{...coverage,privateWithText:401},{...coverage,withPosts:451},{...coverage,unavailable:60}])expect(liveView({...row,report:{...row.report,textCoverage:invalid}}).report?.textCoverage).toBeUndefined();
});
it('localizes saved English criteria without changing qualifications, scores, identities or stored data',()=>{
 const row=matchedAudienceRow();
 row.report.campaignAssessment.criteria[0].label='Ice skating experience within past 365 days';
 row.report.campaignAssessment.criteria[0].requirement='User has personally ice skated within the past 365 days, excluding experiences limited to spectating, skateboarding, or roller skating';
 const before=JSON.stringify(row),view=liveView(row);
 expect(view.report?.campaign?.criteria[0]).toMatchObject({label:'過去365日のアイススケート体験',requirement:expect.stringContaining('スケートボード・ローラースケート')});
 expect(JSON.stringify(row)).toBe(before);
});
it('distinguishes near-complete profile retrieval from scarce demographic evidence',()=>{
 const row=matchedAudienceRow(),total=row.report.audience.people.length;
 const enriched={...row,report:{...row.report,profileCoverage:{requested:total,received:total-1,unavailable:1},textCoverage:{version:1,total,unavailable:1,private:381,privateWithText:152,publicWithText:469,publicWithoutText:158,withPosts:447,withComments:10,budgetLimited:177,audited:627}}};
 const view=liveView(enriched),html=renderToStaticMarkup(createElement(LiveResults,{report:view.report!}));
 expect(html).toContain('全体のプロフィール取得率');expect(html).toContain('99.9%');expect(html).toContain('プロフィールの公開本文を利用');expect(html).toContain('プロフィールの受信は、年齢や性別が分かることを意味しません');
 expect(html).not.toMatch(/PRIVATE|qualityReplay|USD|3000円/);
});
