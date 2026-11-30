import {stoppedRetryFixture} from './profile-retry';
import {groundPerson} from '../../src/domain/audience';
import {groundCampaign} from '../../src/domain/live-campaign';
export function stoppedAiFixture(){
 const {row}=stoppedRetryFixture(),cp=row.checkpoint;
 cp.discardedProfileRuns=[cp.profileJournal.runs[26]];cp.profileFormatRecovery={batch:26,workflowId:`live-profile-format-${row.id}-26`,dispatch:'confirmed'};
 cp.profileJournal.runs.pop();
 for(let i=26;i<51;i++){
  const names=cp.names.slice(i*20,(i+1)*20),unavailable=i===50?0:i===26?2:1;
  cp.profileJournal.runs.push({key:'profiles',actor:'apify/instagram-profile-scraper',runId:`fixture-completed-${i}`,status:'verified',phase:'verified',cleanup:'deleted',capUsd:Math.ceil(names.length*0.0026*10000)/10000,costUsd:names.length*0.002,summary:{profileRecords:names.length,validProfileRecords:names.length-unavailable,unavailableProfiles:unavailable},datasetTotal:names.length-1});
  cp.profileInputs.push(...names.map((username:string,j:number)=>({username,private:j<names.length-unavailable,biography:'',latestPosts:[],...(j>=names.length-unavailable?{unavailable:true}:{})})));
 }
 cp.profileJournal.status='completed';cp.profilePreflightPeople=1009;
 Object.assign(cp.profileInputs.find((p:any)=>p.username===cp.names[144]),{private:false,biography:'女性。25歳。アイススケートが好きです。'});
 const unknown={value:'不明',confidence:0,reason:'明示なし',evidence:[]};
 cp.audience.people=cp.names.slice(0,144).map((username:string,i:number)=>groundPerson(i===0?{username,status:'analyzed',gender:{value:'女性',confidence:.9,reason:'本人記述',evidence:['女性']},age:unknown,interests:[],description:''}:{},username,i===0?['女性']:[],i!==0));
 cp.campaign.people=cp.audience.people.map((p:any)=>({username:p.username,findings:groundCampaign([],cp.campaign,[],cp.startedAt)}));
 cp.aiCostUsd=0.1;cp.aiUsage={provider:'openai',model:'gpt-4.1-mini',calls:2};cp.pendingResponse={operation:'campaign_person',content:'{"person":'};cp.failure={stage:'144',reason:'AI_INCOMPLETE'};
 const operations=[{key:'acquire',state:'completed'},{key:'profiles',state:'started'},{key:'profile-setup',state:'completed'},{key:'profile-finish',state:'completed'},{key:'profile-readback-2',state:'completed'},{key:'profile-retry-26',state:'completed'},...Array.from({length:51},(_,i)=>({key:`profile-batch-${i}`,state:'completed'})),...Array.from({length:145},(_,i)=>({key:String(i),state:i===144?'started':'completed'}))];
 return {row,operations};
}
