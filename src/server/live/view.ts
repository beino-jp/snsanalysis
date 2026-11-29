import { audienceCounts, restrictAudienceInterests, type AudiencePerson } from '../../domain/audience';
import {interestLabel} from '../../domain/interest-label';
export function liveView(row:Record<string,any>){
  const r=row.report;
  // Apply the same rule to historical results, without re-acquiring or re-running AI.
  const people:AudiencePerson[]=(r?.audience?.people??[]).map(restrictAudienceInterests);
  const interests=new Map<string,number>();
  for(const p of people)for(const value of new Set(p.interests.map(i=>interestLabel(i.value))))interests.set(value,(interests.get(value)??0)+1);
  // Client responses intentionally contain aggregates only, never profile/quote checkpoints.
  return {id:row.id,url:row.url,status:row.status,ceilingYen:row.ceiling_yen,actualYen:row.actual_yen,costUsd:row.cost_usd,error:row.error,createdAt:row.created_at,report:r?{
    displayedLikes:r.displayedLikes,displayedComments:r.displayedComments,commentRecords:r.commentRecords,uniqueCommenters:r.uniqueCommenters,
    analyzedPeople:people.length,gender:audienceCounts(people,'gender'),age:audienceCounts(people,'age'),
    interestPeople:people.filter(p=>p.interests.length>0).length,interests:[...interests].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ja')).map(([label,count])=>({label,count})),
    privatePeople:people.filter(p=>p.status==='private').length,insufficientPeople:people.filter(p=>p.status==='insufficient').length,
  }:null};
}
export type LiveView=ReturnType<typeof liveView>;
