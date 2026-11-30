import {audienceCounts,restrictAudienceInterests,type AudiencePerson} from '../../domain/audience';
import {interestLabel} from '../../domain/interest-label';
import {groupInterests,type InterestGroup} from '../../domain/interest-groups';
export type LiveAggregate={
 analyzedPeople:number;gender:Record<string,number>;age:Record<string,number>;interestPeople:number;
 interests:{label:string;count:number}[];privatePeople:number;insufficientPeople:number;interestGroups?:InterestGroup[];
};
export type LiveReportView=LiveAggregate&{
 displayedLikes:number;displayedComments:number;commentRecords:number;uniqueCommenters:number;
 engagement?:{likerRecords:number;identifiedLikers:number;unidentifiedLikers:number;commentPeople:number;bothPeople:number;likersStatus:'received'|'empty_or_unavailable'};
 cohorts?:{comments:LiveAggregate;likes:LiveAggregate};
};
function aggregate(people:AudiencePerson[]):LiveAggregate{
 const interests=new Map<string,number>();
 for(const person of people)for(const value of new Set(person.interests.map(f=>interestLabel(f.value))))interests.set(value,(interests.get(value)??0)+1);
 return {analyzedPeople:people.length,gender:audienceCounts(people,'gender'),age:audienceCounts(people,'age'),interestPeople:people.filter(person=>person.interests.length>0).length,
  interests:[...interests].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ja')).map(([label,count])=>({label,count})),interestGroups:groupInterests(people),
  privatePeople:people.filter(person=>person.status==='private').length,insufficientPeople:people.filter(person=>person.status==='insufficient').length};
}
export function liveView(row:Record<string,any>){
 const report=row.report;
 // Historical results receive the same display rules, without acquisition or AI calls.
 const people:AudiencePerson[]=(report?.audience?.people??[]).map(restrictAudienceInterests);
 let publicReport:LiveReportView|null=null;
 if(report){
  publicReport={...aggregate(people),displayedLikes:report.displayedLikes,displayedComments:report.displayedComments,commentRecords:report.commentRecords,uniqueCommenters:report.uniqueCommenters};
  if(report.scopeMode==='comments_and_likes'&&Array.isArray(report.engagements?.comments)&&Array.isArray(report.engagements?.likes)){
   const comments=new Set<string>(report.engagements.comments),likes=new Set<string>(report.engagements.likes);
   const commentPeople=people.filter(person=>comments.has(person.username)),likePeople=people.filter(person=>likes.has(person.username));
   publicReport.engagement={likerRecords:report.likerRecords,identifiedLikers:likePeople.length,unidentifiedLikers:report.unidentifiedLikers??0,commentPeople:commentPeople.length,bothPeople:people.filter(person=>comments.has(person.username)&&likes.has(person.username)).length,likersStatus:report.likersStatus};
   publicReport.cohorts={comments:aggregate(commentPeople),likes:aggregate(likePeople)};
  }
 }
 // Only aggregate values leave the server. Never return identities or evidence quotes.
 return {id:row.id,url:row.url,status:row.status,ceilingYen:row.ceiling_yen,actualYen:row.actual_yen,costUsd:row.cost_usd,error:row.error,createdAt:row.created_at,report:publicReport};
}
export type LiveView=ReturnType<typeof liveView>;
