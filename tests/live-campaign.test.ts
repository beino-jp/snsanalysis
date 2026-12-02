import {expect,it} from 'vitest';
import {ICE_CAMPAIGN_BRIEF,campaignBrief,campaignPlan,groundCampaign,aggregateCampaign,savedIceAssessment} from '../src/domain/live-campaign';
import {estimateLive,requireEstimateWithinLimit} from '../src/server/live/estimate';
import {liveView} from '../src/server/live/view';
const plan=campaignPlan.parse({criteria:[{id:'c1',label:'過去365日のアイススケート体験',requirement:'滑走体験',kind:'experience',withinDays:365}]});
it('only counts exact retained quotes in dated sources within the requested window',()=>{
 const raw=[{criterionId:'c1',status:'match',evidence:[{sourceIndex:0,quote:'アイススケートで滑った'}]}];
 for(const date of [null,'2024-01-01T00:00:00Z','2027-01-01T00:00:00Z'])expect(groundCampaign(raw,plan,[{text:'アイススケートで滑った',publishedAt:date}],'2026-11-30T00:00:00Z')[0].status).toBe('unknown');
 expect(groundCampaign(raw,plan,[{text:'アイススケートで滑った',publishedAt:'2026-11-01T00:00:00Z'}],'2026-11-30T00:00:00Z')[0].status).toBe('match');
 expect(groundCampaign(raw,plan,[{text:'観戦だけ',publishedAt:'2026-11-01T00:00:00Z'}],'2026-11-30T00:00:00Z')[0].status).toBe('unknown');
 expect(groundCampaign([],plan,[],'2026-11-30T00:00:00Z')[0].status).toBe('unknown');
 expect(()=>groundCampaign([{...raw[0],criterionId:'c4'}],plan,[],'2026-11-30T00:00:00Z')).toThrow();
});
it('keeps sparse, private and historical evidence unknown; never treats generic sports or skateboards as skating',()=>{
 const unknown={value:'不明' as const,confidence:0,reason:'fixture-only',evidence:[]};
 const person=(username:string,value:string,status:'analyzed'|'private'='analyzed')=>({username,status,gender:unknown,age:unknown,description:'',interests:[{value,confidence:0.9,reason:'fixture-only',evidence:['fixture-only']}]});
 const people=[person('one','スキー'),person('two','スケートボード'),person('three','カップル'),person('four','ice skating'),person('five','アイススケート','private')];
 const result=aggregateCampaign(savedIceAssessment(people),new Set(people.map(p=>p.username)),'saved_findings');
 expect(result.matchedPeople).toBe(2);expect(result.criteria.map(c=>c.matched)).toEqual([1,1,0]);expect(result.criteria[2].unknown).toBe(5);
 const view=liveView({report:{audience:{people}}});expect(view.report?.campaign?.basis).toBe('saved_findings');
 expect(JSON.stringify(view)).not.toMatch(/fixture-only|"username"|"evidence"/);
});
it('automatically rejects estimates above 3000 yen and retains the bounded validation reservation',()=>{
 expect(()=>requireEstimateWithinLimit(3000)).not.toThrow();expect(()=>requireEstimateWithinLimit(3001)).toThrow('ANALYSIS_ESTIMATE_LIMIT');expect(()=>requireEstimateWithinLimit(NaN)).toThrow('ESTIMATE_UNAVAILABLE');
 const estimate=estimateLive('https://www.instagram.com/p/FIXTURE_ONLY/',true,true);expect(estimate).toBeGreaterThan(0);expect(estimate).toBeLessThanOrEqual(300);
 expect(campaignBrief.parse(ICE_CAMPAIGN_BRIEF)).toBe(ICE_CAMPAIGN_BRIEF);expect(()=>campaignBrief.parse('健康状態に応じた広告を判定してください')).toThrow();
});
it('aggregates campaign evidence for each source cohort without exposing identities or quotes',()=>{
 const unknown={value:'不明' as const,confidence:0,reason:'fixture',evidence:[]};
 const people=['both','like','comment'].map(username=>({username,status:'analyzed',gender:unknown,age:unknown,interests:[],description:''}));
 const report={scopeMode:'comments_and_likes',audience:{people},engagements:{likes:['both','like'],comments:['both','comment']},aiUsage:{provider:'openai',model:'gpt-4.1-mini',calls:3},campaignAssessment:{brief:ICE_CAMPAIGN_BRIEF,criteria:plan.criteria,people:people.map(p=>({username:p.username,findings:[{criterionId:'c1',status:p.username==='both'?'match':'unknown',evidence:[{sourceIndex:0,quote:'private exact quote'}]}]}))}};
 const view=liveView({report});expect(view.report?.campaign?.matchedPeople).toBe(1);expect(view.report?.cohorts?.likes.campaign?.analyzedPeople).toBe(2);expect(view.report?.ai?.provider).toBe('openai');
 expect(JSON.stringify(view)).not.toMatch(/private exact quote|"username"|"sourceIndex"/);
});
it('bounds a 1000-liker plus 20-comment campaign including all profile batches and token allowances below 3000 yen',()=>{
 const estimate=estimateLive('https://www.instagram.com/p/FIXTURE_ONLY/',true,true,true);
 expect(estimate).toBe(2989);expect(()=>requireEstimateWithinLimit(estimate)).not.toThrow();
});
it('rejects a positive unrelated hobby as contradictory evidence even if its quote exists',()=>{
 const criterion={criteria:[{id:'c1',label:'アイススケートへの関心',requirement:'アイススケートへの関心',kind:'interest' as const,withinDays:null}]};
 const finding=(quote:string)=>[{criterionId:'c1',status:'not_match',evidence:[{sourceIndex:0,quote}]}];
 expect(groundCampaign(finding('旅行が趣味です'),criterion,[{text:'旅行が趣味です',publishedAt:null}],'2026-11-30T00:00:00Z')[0].status).toBe('unknown');
 expect(groundCampaign(finding('アイススケートに興味がない'),criterion,[{text:'アイススケートに興味がない',publishedAt:null}],'2026-11-30T00:00:00Z')[0].status).toBe('not_match');
});
