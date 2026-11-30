import {liveView} from '../../src/server/live/view';
import {ICE_CAMPAIGN_BRIEF,type CampaignAssessment} from '../../src/domain/live-campaign';
// Fictional identities stay on the server. Matches and interest tags deliberately
// overlap only partially: 41 matches, 164 with interests, 24 in their intersection.
export function matchedAudienceRow(){
 const unknown={value:'不明',confidence:0,reason:'PRIVATE_REASON',evidence:[]};
 const people=Array.from({length:1009},(_,i)=>({username:`private_fixture_${i}`,status:'analyzed',gender:i===1||i===140?{value:'女性',confidence:1,reason:'PRIVATE_REASON',evidence:['PRIVATE_QUOTE']}:unknown,age:i===2||i===141?{value:'20代',confidence:1,reason:'PRIVATE_REASON',evidence:['PRIVATE_QUOTE']}:unknown,description:'PRIVATE_DESCRIPTION',interests:i<164?[{value:i%2?'料理':'旅行',confidence:1,reason:'PRIVATE_REASON',evidence:['PRIVATE_QUOTE']}]:[]}));
 const criteria:CampaignAssessment['criteria']=[{id:'c1',label:'アイススケートへの関心',requirement:'本人の公開記述でアイススケートへの関心を確認',kind:'interest',withinDays:null},{id:'c2',label:'子育てとの接点',requirement:'本人の子育てに関する公開記述',kind:'audience',withinDays:null},{id:'c3',label:'過去365日の滑走体験',requirement:'日付がある本人の滑走体験',kind:'experience',withinDays:365}];
 const campaignAssessment:CampaignAssessment={brief:ICE_CAMPAIGN_BRIEF,criteria,people:people.map((p,i)=>({username:p.username,findings:criteria.map((c,k)=>({criterionId:c.id,status:(k===0&&i>=140&&i<144)||(k===1&&i>=144&&i<181)?'match':i<225?'not_match':'unknown',evidence:[]}))}))};
 return {id:'matched-audience-fixture',url:'https://www.instagram.com/p/FIXTURE_ONLY/',created_at:'2026-11-30T10:00:00Z',status:'completed',actual_yen:555,report:{source:'server-analysis',displayedLikes:6400,displayedComments:90,commentRecords:15,uniqueCommenters:15,scopeMode:'available_likes',likerRecords:1000,unidentifiedLikers:0,likersStatus:'received',engagements:{likes:people.slice(0,1000).map(p=>p.username),comments:[...people.slice(140,146),...people.slice(1000)].map(p=>p.username)},audience:{people},campaignAssessment}};
}
export function matchedAudienceFixture(){return liveView(matchedAudienceRow());}
