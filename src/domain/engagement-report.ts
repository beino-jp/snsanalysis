import {z} from 'zod';
import {parseValidationReport} from './validation-report';
import {audiencePerson,restrictAudienceInterests} from './audience';
import {engagementIdentity,mergeEngagements} from './engagements';
import {isSmallSample,SAMPLE_LIKERS,SAMPLE_LIKES_CAP_USD} from './live-sample';
const name=z.string().regex(/^[A-Za-z0-9_.]{1,30}$/);
const identity=z.object({username:name.nullable(),userId:z.string().regex(/^\d{1,40}$/).optional()});
function schema(expanded:boolean,small:boolean){return z.object({
 scopeMode:z.enum(['comments_and_likes','available_likes']),postOwner:name,postOwnerId:z.string().optional(),
 sampleSize:z.literal(200).optional(),
 comments:z.array(identity.extend({text:z.string().max(4000)})).max(20),likers:z.array(identity).max(small?SAMPLE_LIKERS:expanded?1000:20),
 audience:z.object({version:z.literal(1),source:z.literal('public-profile-text'),analyzedAt:z.string().datetime(),people:z.array(audiencePerson).max(small?200:expanded?1020:40)}),
 runs:z.array(z.object({key:z.enum(['post','comments','likes']),actor:z.string(),status:z.literal('verified'),cleanup:z.literal('deleted'),costUsd:z.number().finite().min(0),summary:z.unknown()})).length(3),
});}
function acquisition(raw:unknown,url:string){
 const expanded=(raw as {scopeMode?:unknown})?.scopeMode==='available_likes';
 const small=isSmallSample((raw as {sampleSize?:unknown})?.sampleSize);
 if(small&&!expanded)throw Error('SAMPLE_SCOPE_INVALID');
 const state=schema(expanded,small).parse(raw);
 const legacy=parseValidationReport({...state,...(raw as object),audience:undefined,profileInputs:undefined,runs:state.runs.filter(run=>run.key!=='likes')},url);
 const likes=state.runs.filter(run=>run.key==='likes');
 if(likes.length!==1||likes[0].actor!=='lance_api/instagram-likers-scraper'||likes[0].costUsd>(small?SAMPLE_LIKES_CAP_USD:expanded?1.32:0.05))throw Error('LIKERS_JOURNAL_INVALID');
 const summary=z.object({likerRecords:z.number().int().min(0).max(small?SAMPLE_LIKERS:expanded?1000:20)}).parse(likes[0].summary);
 if(summary.likerRecords!==state.likers.length)throw Error('LIKERS_COUNT_MISMATCH');
 const members=mergeEngagements(state.comments.map(row=>engagementIdentity(row.username,row.userId)),state.likers.map(row=>engagementIdentity(row.username,row.userId)),state.postOwner,state.postOwnerId,small?200:expanded?1020:40);
 const cost=state.runs.reduce((sum,run)=>sum+run.costUsd,0);
 if(cost>(small?0.35400001:expanded?1.42000001:0.15000001))throw Error('ENGAGEMENT_COST_EXCEEDED');
 return {state,legacy,members,cost,summary,expanded,small};
}
export function validateEngagementAcquisition(raw:unknown,url:string){const {members,cost}=acquisition(raw,url);return {names:members.names,costUsd:cost};}
export function parseEngagementReport(raw:unknown,url:string){
 const {state,legacy,members,cost,summary,expanded,small}=acquisition(raw,url);
 const audience={...state.audience,people:state.audience.people.map(restrictAudienceInterests)};
 const names=audience.people.map(person=>person.username);
 if(new Set(names).size!==names.length||names.length!==members.names.length||names.some(name=>!members.names.includes(name)))throw Error('ENGAGEMENT_AUDIENCE_MISMATCH');
 return {...legacy,scopeMode:state.scopeMode,...small?{sampleSize:200 as const}:{},likerLimit:small?SAMPLE_LIKERS:expanded?1000:20,audience,engagements:{comments:members.comments,likes:members.likes},likerRecords:summary.likerRecords,unidentifiedLikers:members.unidentifiedLikers,likersStatus:summary.likerRecords?'received' as const:'empty_or_unavailable' as const,costUsd:cost};
}
