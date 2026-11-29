import {expect,it} from 'vitest';
import {liveView} from '../src/server/live/view';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import LiveAnalysis from '../src/components/live-analysis';
it('never sends individual identifiers, profile text or evidence in client results',()=>{
  const finding={value:'不明',confidence:0,reason:'private detail',evidence:['private quote']};
  const output=liveView({id:'test',checkpoint:{secret:'checkpoint-secret'},report:{audience:{people:[{username:'real-person',status:'analyzed',gender:finding,age:finding,interests:[{...finding,value:'旅行'}]}]}}});
  const text=JSON.stringify(output);
  for(const secret of ['real-person','private detail','private quote','checkpoint-secret'])expect(text).not.toContain(secret);
  expect(output.report?.gender).toEqual({'不明':1});expect(output.report?.interests).toEqual([{label:'旅行',count:1}]);
});
it('shows preparation state and cost confirmation without enabling paid execution',()=>{
  const html=renderToStaticMarkup(createElement(LiveAnalysis,{enabled:false}));
  expect(html).toContain('実データ分析は準備中');expect(html).toContain('disabled');expect(html).toContain('対象と費用を確認する');
});
it('filters historical sensitive tags and recomputes people counts without changing stored records or cost',()=>{
 const unknown={value:'不明',confidence:0,reason:'不足',evidence:[]};
 const interest=(value:string)=>({value,confidence:1,reason:'公開記述',evidence:[value]});
 const person={username:'fixture_person',status:'analyzed',gender:unknown,age:unknown,description:'politics',interests:[interest('politics')]};
 const row={actual_yen:20,report:{audience:{people:[person,{...person,username:'fixture_other',interests:[interest('政治'),interest('旅行')]}]}}};
 const before=JSON.stringify(row),view=liveView(row);
 expect(view.report?.interestPeople).toBe(1);expect(view.report?.analyzedPeople).toBe(2);
 expect(view.report?.interests).toEqual([{label:'旅行',count:1}]);expect(view.actualYen).toBe(20);
 expect(JSON.stringify(view)).not.toMatch(/politics|政治|fixture_person/);
 expect(JSON.stringify(row)).toBe(before);
});
