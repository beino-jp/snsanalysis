import {stoppedAudienceFixture} from './continuation';
import {mergeEngagements} from '../../src/domain/engagements';
export function stoppedQuotaFixture(now=Date.now()){
 const row:any=stoppedAudienceFixture(),cp=row.checkpoint;
 cp.executionVersion=2;cp.startedAt=new Date(now-600000).toISOString();cp.audience.analyzedAt=cp.startedAt;
 cp.likers=cp.likers.slice(0,399);cp.names=mergeEngagements(cp.comments,cp.likers,cp.postOwner,cp.postOwnerId,1020).names;
 cp.runs[2].costUsd=0.52;cp.runs[2].summary.likerRecords=399;
 cp.profileInputs=cp.names.slice(0,20).map((username:string,i:number)=>({username,private:i!==0,biography:i===0?'女性。25歳。旅行が好きです。':'',latestPosts:[],...i===19?{unavailable:true}: {}}));
 cp.profilePreflightPeople=0;
 cp.profileJournal={status:'manual_check_required',runs:[{key:'profiles',actor:'apify/instagram-profile-scraper',runId:'fixture-quota-first',build:'0.0.1',status:'verified',phase:'verified',cleanup:'deleted',capUsd:0.052,costUsd:0.0468,datasetTotal:19,summary:{profileRecords:19,validProfileRecords:19,unavailableProfiles:1}},{key:'profiles',actor:'apify/instagram-profile-scraper',build:'0.0.1',capUsd:0.052,status:'start_unknown',phase:'starting',failureReason:'UNCLASSIFIED'}]};
 cp.failure={stage:'profile-batch-1',reason:'PROVIDER_HTTP_403',recordedAt:new Date(now-300000).toISOString()};
 row.created_at=cp.startedAt;
 const operations=[{key:'acquire',state:'completed'},{key:'profile-setup',state:'completed'},{key:'profile-batch-0',state:'completed'},{key:'profile-batch-1',state:'started'}];
 return {row,operations};
}
