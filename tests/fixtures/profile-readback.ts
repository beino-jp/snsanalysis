import {stoppedAudienceFixture,stoppedOperations} from './continuation';
export function stoppedReadbackFixture(){
 const row:any=stoppedAudienceFixture(),cp:any=row.checkpoint;
 cp.executionVersion=2;cp.previousProfileRuns=cp.profileJournal.runs;
 cp.profileContinuation={workflowId:`live-profile-continuation-${row.id}`,dispatch:'confirmed',unconfirmedCostCeilingUsd:1.3,priorKnownCostUsd:0};
 cp.profileJournal={status:'ready',runs:Array.from({length:3},(_,i)=>({key:'profiles',actor:'apify/instagram-profile-scraper',runId:`fixture-profile-${i}`,capUsd:0.052,costUsd:0.0494,datasetTotal:19,summary:{profileRecords:19},status:i<2?'verified':'SUCCEEDED',phase:i<2?'verified':'saving',...(i<2?{cleanup:'deleted'}:{})}))};
 cp.profileInputs=[0,1].flatMap(i=>cp.names.slice(i*20,i*20+19).map((username:string)=>({username,private:true,biography:'',latestPosts:[]})));
 const publicProfile=cp.profileInputs.find((p:any)=>p.username==='comment_0');if(publicProfile)Object.assign(publicProfile,{private:false,biography:'女性。25歳。アイススケートが好きです。'});
 cp.profilePreflightPeople=40;cp.failure={stage:'profile-batch-2',reason:'UNCLASSIFIED'};
 const operations=[...stoppedOperations,{key:'profile-setup',state:'completed'},...Array.from({length:3},(_,i)=>({key:`profile-batch-${i}`,state:i<2?'completed':'started'}))];
 return {row,operations};
}
