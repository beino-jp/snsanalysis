import {AVAILABLE_LIKES_SCOPE,MAX_AVAILABLE_PEOPLE,MAX_ENGAGEMENT_PEOPLE} from './engagement-plan';
export function liveAudienceCount(row:{status:string;checkpoint?:{scopeMode?:unknown;names?:unknown;sampleSize?:unknown}}){
 if(row.status==='completed')return 0;
 const names=row.checkpoint?.names;
 const limit=row.checkpoint?.sampleSize===200?200:row.checkpoint?.scopeMode===AVAILABLE_LIKES_SCOPE?MAX_AVAILABLE_PEOPLE:MAX_ENGAGEMENT_PEOPLE;
 if(!Array.isArray(names)||names.length>limit)throw Error('ANALYSIS_AUDIENCE_INVALID');
 return names.length;
}

export function remainingRange(row:any,index:number){
 const count=liveAudienceCount(row),cp=row.checkpoint,continuation=cp?.analysisContinuation;
 if(!Number.isInteger(index)||index<0||index>=count||continuation?.index!==index||!['requested','confirmed','unknown'].includes(continuation.dispatch)||cp.profileJournal?.status!=='completed'||cp.audience?.people?.length!==index||cp.pendingResponse)throw Error('WORKFLOW_RANGE_INVALID');
 return {startIndex:index,people:count};
}
export function profileQuotaRange(row:any,batch:number){
 const people=liveAudienceCount(row),cp=row.checkpoint,recovery=cp?.profileQuotaRecovery;
 if(!Number.isInteger(batch)||batch<0||batch>=Math.ceil(people/20)||recovery?.batch!==batch||!['requested','confirmed','unknown'].includes(recovery.dispatch)||cp.profileJournal?.runs?.length!==batch||cp.profileInputs?.length!==batch*20||cp.audience?.people?.length!==0||cp.pendingResponse)throw Error('WORKFLOW_RANGE_INVALID');
 return {startBatch:batch,people};
}
