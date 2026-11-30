import {expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import LiveResults from '../src/components/live-results';
const report={displayedLikes:100,displayedComments:50,commentRecords:4,uniqueCommenters:4,analyzedPeople:3,gender:{女性:1,不明:2},age:{不明:3},privatePeople:1,insufficientPeople:1,interestPeople:1,interests:[{label:'旅行',count:1}]};
it('uses all analyzed people as the denominator and separates evidence coverage from demographics',()=>{
 const html=renderToStaticMarkup(createElement(LiveResults,{report,actualYen:11}));
 expect(html).toContain('性別の根拠あり');expect(html).toContain('年代の根拠あり');expect(html).toContain('関心の根拠あり');
 expect(html).toContain('<strong>1</strong><span> / 3人</span>');
 expect(html).toContain('<strong>0</strong><span> / 3人</span>');
 expect(html).toContain('33.3%');expect(html).toContain('66.7%');
 expect(html).toContain('いいねした人全体を代表する結果ではありません');
 expect(html).not.toContain('今回の利用額');expect(html).not.toContain('正答率');
});
it('handles zero analyzed people without invalid percentages or dropping the cost',()=>{
 const html=renderToStaticMarkup(createElement(LiveResults,{report:{...report,analyzedPeople:0,gender:{},age:{},interestPeople:0,interests:[]},actualYen:0}));
 expect(html).not.toMatch(/NaN|Infinity/);expect(html).not.toContain('今回の利用額');expect(html).toContain('集計できる対象者はいません');
});
it('explains unknown interests without implying lack of interest or inventing evidence',()=>{
 const html=renderToStaticMarkup(createElement(LiveResults,{report:{...report,interestPeople:0,interests:[]},actualYen:20}));
 expect(html).toContain('関心を判断できる公開情報は見つかりませんでした');expect(html).toContain('3人は、公開情報だけでは判断できません');expect(html).not.toContain('残りの0人');
});
it('keeps demographics ahead of an unperformed campaign assessment and does not present all unknown as a measured rejection',async()=>{
 const {liveView}=await import('../src/server/live/view');
 const unknown={value:'不明',confidence:0,reason:'fixture',evidence:[]};
 const people=Array.from({length:34},(_,index)=>({username:`fixture_${index}`,status:'analyzed',gender:index===0?{value:'女性',confidence:1,reason:'fixture',evidence:['fixture']}:unknown,age:unknown,description:'',interests:[]}));
 const data=liveView({report:{displayedLikes:6118,displayedComments:93,commentRecords:15,uniqueCommenters:15,scopeMode:'comments_and_likes',likerRecords:20,unidentifiedLikers:0,likersStatus:'received',engagements:{likes:people.slice(0,20).map(p=>p.username),comments:people.slice(19).map(p=>p.username)},audience:{people}}}).report!;
 const html=renderToStaticMarkup(createElement(LiveResults,{report:data,actualYen:20}));
 expect(html.indexOf('性別・年代')).toBeLessThan(html.indexOf('案件別評価は未実施'));
 expect(html).toContain('0.3%');expect(html).toContain('性別を確認できた人');expect(html).toContain('女性');
 expect(html).toContain('案件条件ごとのAI判定がありません');expect(html).not.toContain('案件との接点を判断する材料が不足');
 expect(html).toContain('性別 × 年代');expect(data.genderAge?.reduce((sum,cell)=>sum+cell.count,0)).toBe(34);
});
