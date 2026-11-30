import {stoppedAiFixture} from './ai-continuation';
import {groundPerson} from '../../src/domain/audience';
import {groundCampaign} from '../../src/domain/live-campaign';
export function stoppedBoundaryFixture(){
 const {row,operations}=stoppedAiFixture(),cp=row.checkpoint;
 delete cp.pendingResponse;delete cp.failure;
 cp.aiContinuation={index:144,retryCurrent:true,workflowId:`live-ai-${row.id}-144`,dispatch:'confirmed',priorResponse:{operation:'campaign_person',costAccounted:true}};cp.aiRetries=[144];
 for(let i=144;i<523;i++){const username=cp.names[i];cp.audience.people.push(groundPerson({},username,[],true));cp.campaign.people.push({username,findings:groundCampaign([],cp.campaign,[],cp.startedAt)});}
 operations.find(op=>op.key==='144')!.state='completed';for(let i=145;i<523;i++)operations.push({key:String(i),state:'completed'});operations.push({key:'ai-resume-144',state:'completed'});
 return {row,operations};
}
