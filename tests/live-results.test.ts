import {expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import LiveResults from '../src/components/live-results';
import {prOutcomeFixture} from './fixtures/pr-outcome';
import {matchedAudienceFixture} from './fixtures/matched-audience';
const report={displayedLikes:100,displayedComments:50,commentRecords:4,uniqueCommenters:4,analyzedPeople:3,gender:{女性:1,不明:2},age:{不明:3},privatePeople:1,insufficientPeople:1,interestPeople:1,interests:[{label:'旅行',count:1}]};
it('uses all analyzed people as the denominator and separates evidence coverage from demographics',()=>{
 const html=renderToStaticMarkup(createElement(LiveResults,{report}));
 expect(html).toContain('性別の根拠あり');expect(html).toContain('年代の根拠あり');expect(html).toContain('関心の根拠あり');
 expect(html).toContain('<strong>1</strong><span> / 3人</span>');
 expect(html).toContain('<strong>0</strong><span> / 3人</span>');
 expect(html).toContain('33.3%');expect(html).toContain('66.7%');
 expect(html).toContain('いいねした人全体を代表する結果ではありません');
 expect(html).not.toContain('今回の利用額');expect(html).not.toContain('正答率');
});
it('handles zero analyzed people without invalid percentages or financial details',()=>{
 const html=renderToStaticMarkup(createElement(LiveResults,{report:{...report,analyzedPeople:0,gender:{},age:{},interestPeople:0,interests:[]}}));
 expect(html).not.toMatch(/NaN|Infinity/);expect(html).not.toContain('今回の利用額');expect(html).toContain('集計できる対象者はいません');
});
it('explains unknown interests without implying lack of interest or inventing evidence',()=>{
 const html=renderToStaticMarkup(createElement(LiveResults,{report:{...report,interestPeople:0,interests:[]}}));
 expect(html).toContain('関心を判断できる公開情報は見つかりませんでした');expect(html).toContain('3人は、公開情報だけでは判断できません');expect(html).not.toContain('残りの0人');
});
it('distinguishes an unperformed campaign assessment from rejection and retains demographics',async()=>{
 const {liveView}=await import('../src/server/live/view');
 const unknown={value:'不明',confidence:0,reason:'fixture',evidence:[]};
 const people=Array.from({length:34},(_,index)=>({username:`fixture_${index}`,status:'analyzed',gender:index===0?{value:'女性',confidence:1,reason:'fixture',evidence:['fixture']}:unknown,age:unknown,description:'',interests:[]}));
 const data=liveView({report:{displayedLikes:6118,displayedComments:93,commentRecords:15,uniqueCommenters:15,scopeMode:'comments_and_likes',likerRecords:20,unidentifiedLikers:0,likersStatus:'received',engagements:{likes:people.slice(0,20).map(p=>p.username),comments:people.slice(19).map(p=>p.username)},audience:{people}}}).report!;
 const html=renderToStaticMarkup(createElement(LiveResults,{report:data}));
 expect(html.indexOf('案件別評価は未実施')).toBeLessThan(html.indexOf('性別・年代'));
 expect(html).toContain('0.3%');expect(html).toContain('記述を確認');expect(html).toContain('女性');
 expect(html).toContain('案件条件ごとのAI判定がありません');expect(html).not.toContain('案件との接点を判断する材料が不足');
 expect(html).toContain('性別 × 年代');expect(data.genderAge?.reduce((sum,cell)=>sum+cell.count,0)).toBe(34);
});
it('puts the bounded campaign finding before demographics without scoring PR success or extrapolating to all likes',()=>{
 const fixture=prOutcomeFixture().report!;
 const html=renderToStaticMarkup(createElement(LiveResults,{report:fixture}));
 expect(html).toContain('案件条件との接点を19人に確認しました');expect(html).toContain('1,009人中 19人');
 expect(html).toContain('6,400');expect(html).toContain('このうち <strong>1,000人</strong> を今回の分析対象に');
 expect(html).toContain('来場・購買・問い合わせなどの実績は未取得');expect(html).not.toContain('いいねから分析');
 expect(html.indexOf('今回のPRで確認できたこと')).toBeLessThan(html.indexOf('性別・年代'));
 expect(html).toContain('1.9%');expect(html).toContain('不明 <strong>1,003人</strong>');
 expect(html.indexOf('旅行・お出かけ')).toBeLessThan(html.indexOf('その他の関心'));
});
it('initially shows interests and demographics of the 41 matched people, while keeping the whole-population reference explicit',()=>{
 const html=renderToStaticMarkup(createElement(LiveResults,{report:matchedAudienceFixture().report!}));
 expect(html).toContain('案件に接点がある41人の特徴');expect(html).toContain('41人中 24人');expect(html).not.toContain('1,009人中 164人');
 expect(html).toContain('反応した人全体');expect(html).toContain('1,009人');expect(html).toContain('この人たちの普段の趣味・関心');expect(html).toContain('不明 <strong>40人</strong>');
 expect(html).not.toMatch(/private_fixture|PRIVATE_QUOTE|PRIVATE_REASON/);
});
it('never turns an all-unknown campaign, a zero-match result or an empty cohort into a negative score',()=>{
 const source=prOutcomeFixture().report!;
 for(const total of [0,1009]){
  const report={...source,analyzedPeople:total,campaign:{...source.campaign!,analyzedPeople:total,matchedPeople:0,unknownPeople:total,criteria:source.campaign!.criteria.map(c=>({...c,matched:0,notMatched:0,unknown:total}))}};
  const html=renderToStaticMarkup(createElement(LiveResults,{report}));
  expect(html).toContain('案件との接点を判断する材料が不足');expect(html).toContain('PRの失敗を意味するものではありません');expect(html).not.toMatch(/NaN|Infinity/);expect(html).toContain('<strong>—</strong><span> / 100点</span>');
 }
 const html=renderToStaticMarkup(createElement(LiveResults,{report:{...source,campaign:{...source.campaign!,matchedPeople:0,unknownPeople:500}}}));
 expect(html).toContain('今回確認できた範囲では、案件との接点は見つかりません');expect(html).toContain('不関心と扱いません');
});
it('places a known-only score beside sparse evidence coverage and discloses its method',()=>{
 const html=renderToStaticMarkup(createElement(LiveResults,{report:prOutcomeFixture().report!}));
 expect(html).toContain('案件適合スコア');expect(html).toContain('<strong>100</strong><span> / 100点</span>');
 expect(html).toContain('参考スコア');expect(html).toContain('情報の充足度 <strong>0.8%</strong>');
 expect(html).toContain('1,009人 × 3条件');expect(html).toContain('25 / 3,027項目');
 expect(html).toContain('同じ重みで平均');expect(html).toContain('統計的な信頼度ではありません');
 expect(html.indexOf('案件適合スコア')).toBeLessThan(html.indexOf('案件条件との接点を19人'));
 expect(html).not.toContain('PR成功');
});
it('explains a bounded collection separately from the post count without inventing a provider failure',()=>{
 const source=prOutcomeFixture().report!;
 const html=renderToStaticMarkup(createElement(LiveResults,{report:{...source,engagement:{...source.engagement!,identifiedLikers:397,likerRecords:400,unidentifiedLikers:2}}}));
 expect(html).toContain('いいねの取得上限は1,000人、今回の分析対象は397人');expect(html).toContain('取得した一覧は400件');expect(html).toContain('ユーザー名を確認できない記録は2件');expect(html).not.toContain('利用枠超過');
});
it('presents a report with next actions and evidence proportions while qualifying a sparse low score',()=>{
 const source=prOutcomeFixture().report!,campaign={...source.campaign!,unknownPeople:850,criteria:source.campaign!.criteria.map(c=>({...c,notMatched:c.matched*9,unknown:1009-c.matched*10}))};
 const html=renderToStaticMarkup(createElement(LiveResults,{report:{...source,campaign},createdAt:'2026-12-01T09:52:11Z',url:'https://www.instagram.com/p/FIXTURE_ONLY/'}));
 expect(html).toContain('PRマーケティングレポート');expect(html).toContain('印刷・PDF保存');expect(html).toContain('次の施策のヒント');expect(html).toContain('情報が限られるため、総合評価は参考値');expect(html).not.toContain('案件との適合度が低い');
 expect(html).toContain('接点あり8人、条件と異なる72人、判断できない929人');expect(html).toContain('入力した本文量の詳しい記録がありません');expect(html).toContain('2026/12/1 18:52:11');
 expect(html).not.toMatch(/円|USD|ceilingYen|costUsd/);
});
