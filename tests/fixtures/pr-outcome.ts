import type {LiveReportView,LiveAggregate,LiveView} from '../../src/server/live/view';
// Aggregate-only synthetic report. No external calls or real account identities.
function aggregate(total:number,matched:number,counts:[number,number,number]):LiveAggregate{
 return {analyzedPeople:total,gender:{女性:3,男性:3,不明:total-6},age:{'20代':8,'30代':10,不明:total-18},interestPeople:Math.min(180,total),privatePeople:Math.min(470,total),insufficientPeople:Math.min(120,total),
  interests:[{label:'旅行',count:35}],interestGroups:[{label:'その他の関心',count:140,interests:[{label:'読書',count:70},{label:'音楽',count:80}]},{label:'旅行・お出かけ',count:35,interests:[{label:'旅行',count:35}]},{label:'スポーツ・運動',count:22,interests:[{label:'スキー',count:22}]}],
  campaign:{basis:'ai',brief:'アイススケート体験イベントのPR。関心がある人、子育て中の人、最近滑った人からの反応を確認する。',analyzedPeople:total,matchedPeople:matched,unknownPeople:total-matched,
   criteria:['アイススケートへの関心','子育てとの接点','過去365日の滑走体験'].map((label,i)=>({id:`c${i+1}`,label,requirement:['アイススケートへの関心を示す公開記述','本人の子育てに関する公開記述','日付付きの本人の滑走体験'][i],matched:counts[i],notMatched:0,unknown:total-counts[i]}))}};
}
export function prOutcomeFixture():LiveView{
 const all=aggregate(1009,19,[8,14,3]),likes=aggregate(1000,18,[8,13,3]),comments={...aggregate(20,2,[1,2,0]),analyzedPeople:15,gender:{不明:15},age:{不明:15},interestPeople:5,privatePeople:7,insufficientPeople:2,interests:[{label:'旅行',count:5}],interestGroups:[{label:'旅行・お出かけ',count:5,interests:[{label:'旅行',count:5}]}]};
 comments.campaign={...comments.campaign!,analyzedPeople:15,unknownPeople:13,criteria:comments.campaign!.criteria.map(c=>({...c,unknown:15-c.matched}))};
 const report:LiveReportView={...all,scopeMode:'available_likes',displayedLikes:6400,displayedComments:90,commentRecords:15,uniqueCommenters:15,profileCoverage:{requested:1009,received:960,unavailable:49},ai:{provider:'openai',model:'gpt-4.1-mini',calls:400},engagement:{likerLimit:1000,likerRecords:1000,identifiedLikers:1000,unidentifiedLikers:0,commentPeople:15,bothPeople:6,likersStatus:'received'},cohorts:{likes,comments}};
 return {id:'pr-outcome-fixture',url:'https://www.instagram.com/p/FIXTURE_ONLY/',status:'completed',ceilingYen:3000,actualYen:null,costUsd:null,error:null,createdAt:'2026-11-30T10:00:00Z',report};
}
