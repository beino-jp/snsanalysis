import {mergeEngagements} from '../../src/domain/engagements';
import {savedIceAssessment} from '../../src/domain/live-campaign';
export function stoppedAudienceFixture(){
 const likers=Array.from({length:1000},(_,i)=>({username:`like_${i}`,userId:String(i+100)}));
 const comments=Array.from({length:15},(_,i)=>({username:i<6?`like_${i}`:`comment_${i-6}`,userId:String(i<6?i+100:i+10),text:'fixture only'}));
 const names=mergeEngagements(comments,likers,'fixture_owner','1',1020).names;
 const base={status:'verified',cleanup:'deleted'};
 const checkpoint={status:'completed',scopeMode:'available_likes',startedAt:'2026-11-30T00:00:00Z',postOwner:'fixture_owner',postOwnerId:'1',comments,likers,names,audience:{version:1,source:'public-profile-text',analyzedAt:'2026-11-30T00:00:00Z',people:[]},profileInputs:[],aiCostUsd:0,aiUsage:{provider:'openai',model:'gpt-4.1-mini',calls:0},campaign:savedIceAssessment([]),runs:[{...base,key:'post',actor:'apify/instagram-scraper',costUsd:0.005,summary:{postRecords:1,displayedLikes:12000,displayedComments:93}},{...base,key:'comments',actor:'apify/instagram-comment-scraper',costUsd:0.01,summary:{commentRecords:15,uniqueCommenters:15}},{...base,key:'likes',actor:'lance_api/instagram-likers-scraper',costUsd:1.3015,summary:{likerRecords:1000}}],profileJournal:{status:'ready',runs:[{key:'profiles',actor:'apify/instagram-profile-scraper',runId:'fixture-only-prior-run',status:'READY',cleanup:'deleted',capUsd:1.3}]}};
 return {id:'00000000-0000-4000-8000-000000000009',owner_email:'continuation-fixture@example.test',url:'https://www.instagram.com/p/CONTINUATION_FIXTURE/',created_at:'2026-11-30T00:00:00Z',period:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date()),status:'manual_check_required',ceiling_yen:3000,actual_yen:null,cost_usd:null,report:null,completed_at:null,checkpoint};
}
export const stoppedOperations=[{key:'acquire',state:'completed'},{key:'profiles',state:'started'}];
