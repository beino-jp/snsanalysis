import {AVAILABLE_LIKES_SCOPE,MAX_AVAILABLE_PEOPLE,MAX_ENGAGEMENT_PEOPLE} from './engagement-plan';
export function liveAudienceCount(row:{status:string;checkpoint?:{scopeMode?:unknown;names?:unknown}}){
 if(row.status==='completed')return 0;
 const names=row.checkpoint?.names;
 const limit=row.checkpoint?.scopeMode===AVAILABLE_LIKES_SCOPE?MAX_AVAILABLE_PEOPLE:MAX_ENGAGEMENT_PEOPLE;
 if(!Array.isArray(names)||names.length>limit)throw Error('ANALYSIS_AUDIENCE_INVALID');
 return names.length;
}
