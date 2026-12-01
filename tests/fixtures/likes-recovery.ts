import {savedIceAssessment} from '../../src/domain/live-campaign';
import {mergeEngagements} from '../../src/domain/engagements';
export function stoppedLikersFixture(){
 const startedAt=new Date(Date.now()-600000).toISOString(),comments=Array.from({length:10},(_,i)=>({username:`comment_fixture_${i}`,userId:String(i+500),text:'fixture only'}));
 const checkpoint={executionVersion:2,scopeMode:'available_likes',status:'ready',startedAt,comments,likers:[],postOwner:'fixture_owner',postOwnerId:'1',names:mergeEngagements(comments,[],'fixture_owner','1',1020).names,
  audience:{version:1,source:'public-profile-text',analyzedAt:startedAt,people:[]},campaign:savedIceAssessment([]),aiCostUsd:0,aiUsage:{provider:'openai',model:'gpt-4.1-mini',calls:0},
  runs:[{key:'post',actor:'apify/instagram-scraper',runId:'fixture_post',build:'1.0.0',status:'verified',phase:'verified',cleanup:'deleted',capUsd:0.01,costUsd:0,datasetTotal:0,summary:{postRecords:1,displayedLikes:12000,displayedComments:30}},{key:'comments',actor:'apify/instagram-comment-scraper',runId:'fixture_comments',build:'1.0.0',status:'verified',phase:'verified',cleanup:'deleted',capUsd:0.09,costUsd:0,datasetTotal:0,summary:{commentRecords:10,uniqueCommenters:10}},{key:'likes',actor:'lance_api/instagram-likers-scraper',runId:'fixture_likes',build:'1.0.27',status:'READY',phase:'waiting',cleanup:'deleted',capUsd:1.32,failureReason:'UNCLASSIFIED'}],
  failure:{stage:'acquire',reason:'PROVIDER_HTTP_502',recordedAt:new Date(Date.now()-500000).toISOString()}};
 const row={id:'00000000-0000-4000-8000-000000000011',owner_email:'likes-fixture@example.test',url:'https://www.instagram.com/p/LIKES_RECOVERY_FIXTURE/',created_at:startedAt,period:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date()),status:'manual_check_required',ceiling_yen:3000,actual_yen:null,cost_usd:null,report:null,completed_at:null,checkpoint};
 return {row,operations:[{key:'acquire',state:'started'}]};
}
