import {stoppedReadbackFixture} from './profile-readback';
export function stoppedRetryFixture(){
 const {row}=stoppedReadbackFixture(),cp=row.checkpoint;
 cp.profileRepair={batch:2,workflowId:`live-profile-repair-${row.id}`,dispatch:'confirmed'};
 cp.profileJournal={status:'ready',runs:Array.from({length:27},(_,i)=>({key:'profiles',actor:'apify/instagram-profile-scraper',runId:`fixture-format-${i}`,capUsd:0.052,costUsd:i===26?0.0364:i===4?0.052:0.0494,datasetTotal:i===4?17:i===10?16:19,status:i<26?'verified':'SUCCEEDED',phase:i<26?'verified':'reading',cleanup:'deleted',...(i<26?{summary:{profileRecords:i===4?20:19}}:{failureReason:'PROFILE_OUTPUT_INVALID'})}))};
 cp.profileInputs=Array.from({length:26},(_,i)=>cp.names.slice(i*20,i*20+(i===4?20:19)).map((username:string)=>({username,private:true,biography:'',latestPosts:[]}))).flat();
 const publicProfile=cp.profileInputs.find((p:any)=>p.username==='comment_0');if(publicProfile)Object.assign(publicProfile,{private:false,biography:'女性。25歳。アイススケートが好きです。'});
 cp.profilePreflightPeople=520;cp.failure={stage:'profile-batch-26',reason:'PROFILE_OUTPUT_INVALID'};
 const operations=[{key:'acquire',state:'completed'},{key:'profiles',state:'started'},{key:'profile-setup',state:'completed'},{key:'profile-readback-2',state:'completed'},...Array.from({length:27},(_,i)=>({key:`profile-batch-${i}`,state:i<26?'completed':'started'}))];
 return {row,operations};
}
