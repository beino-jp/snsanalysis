import {audienceCounts,restrictAudienceInterests,type AudiencePerson} from '../../domain/audience';
import {aggregateCampaign,savedIceAssessment,type CampaignAssessment} from '../../domain/live-campaign';
import {interestLabel} from '../../domain/interest-label';
import {groupInterests,type InterestGroup} from '../../domain/interest-groups';
import {interestBenchmark} from './interest-benchmark';
export type AudienceAggregate={
 interestBenchmark?:ReturnType<typeof interestBenchmark>;
 genderAge?:{gender:string;age:string;count:number}[];
 analyzedPeople:number;gender:Record<string,number>;age:Record<string,number>;interestPeople:number;
 interests:{label:string;count:number}[];privatePeople:number;insufficientPeople:number;interestGroups?:InterestGroup[];
};
export type LiveAggregate=AudienceAggregate&{campaign?:ReturnType<typeof aggregateCampaign>;matchedAudience?:AudienceAggregate};
export type LiveReportView=LiveAggregate&{
 aiQuality?:{retried:number;incomplete:number;refused:number};
 profileCoverage?:{requested:number;received:number;unavailable:number};
 textCoverage?:{version:1;total:number;unavailable:number;private:number;privateWithText:number;publicWithText:number;publicWithoutText:number;withPosts:number;withComments?:number;budgetLimited:number;audited:number};
 ai?:{provider:'openai';model:'gpt-4.1-mini';calls:number};
 scopeMode?:'comments'|'comments_and_likes'|'available_likes';
 sampleSize?:200;
 displayedLikes:number;displayedComments:number;commentRecords:number;uniqueCommenters:number;
 engagement?:{likerLimit?:number;likerRecords:number;identifiedLikers:number;unidentifiedLikers:number;commentPeople:number;bothPeople:number;likersStatus:'received'|'empty_or_unavailable'};
 cohorts?:{comments:LiveAggregate;likes:LiveAggregate};
};
function aggregate(people:AudiencePerson[]):AudienceAggregate{
 const interests=new Map<string,number>();
 for(const person of people)for(const value of new Set(person.interests.map(f=>interestLabel(f.value))))interests.set(value,(interests.get(value)??0)+1);
 const cross=new Map<string,{gender:string;age:string;count:number}>();
 for(const person of people){const gender=person.gender.value,age=person.age.value,key=gender+'|'+age;cross.set(key,{gender,age,count:(cross.get(key)?.count??0)+1});}
 return {interestBenchmark:interestBenchmark(people),genderAge:[...cross.values()],analyzedPeople:people.length,gender:audienceCounts(people,'gender'),age:audienceCounts(people,'age'),interestPeople:people.filter(person=>person.interests.length>0).length,
  interests:[...interests].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ja')).map(([label,count])=>({label,count})),interestGroups:groupInterests(people),
  privatePeople:people.filter(person=>person.status==='private').length,insufficientPeople:people.filter(person=>person.status==='insufficient').length};
}
export function liveView(row:Record<string,any>){
 const report=row.report;
 const finishedPending=row.status==='manual_check_required'&&report?.source==='server-analysis'&&report.analysisFinished===true&&report.billingPending===true;
 // Historical results receive the same display rules, without acquisition or AI calls.
 const people:AudiencePerson[]=(report?.audience?.people??[]).map(restrictAudienceInterests);
 let publicReport:LiveReportView|null=null;
 if(report){
  const assessment:CampaignAssessment=report.campaignAssessment??savedIceAssessment(people);
  const campaign=(subset:AudiencePerson[])=>aggregateCampaign(assessment,new Set(subset.map(p=>p.username)),report.campaignAssessment?'ai':'saved_findings');
  // Campaign criteria include audience/experience as well as interests. Join the
  // actual matched identities; a match is not necessarily an interest-tagged person.
  const matched=report.campaignAssessment?new Set(assessment.people.filter(p=>p.findings.some(f=>f.status==='match')).map(p=>p.username)):null;
  const summarize=(subset:AudiencePerson[]):LiveAggregate=>({...aggregate(subset),campaign:campaign(subset),...matched?{matchedAudience:aggregate(subset.filter(p=>matched.has(p.username)))}:{}});
  publicReport={...summarize(people),scopeMode:report.scopeMode==='available_likes'?'available_likes':report.scopeMode==='comments_and_likes'?'comments_and_likes':'comments',displayedLikes:report.displayedLikes,displayedComments:report.displayedComments,commentRecords:report.commentRecords,uniqueCommenters:report.uniqueCommenters};
  if(report.sampleSize===200&&people.length<=200)publicReport.sampleSize=200;
  const quality=report.aiQuality;
  if(quality&&[quality.retried,quality.incomplete,quality.refused].every(n=>Number.isInteger(n)&&n>=0&&n<=people.length)&&quality.refused<=quality.incomplete)publicReport.aiQuality={retried:quality.retried,incomplete:quality.incomplete,refused:quality.refused};
  const coverage=report.profileCoverage;
  if(coverage&&[coverage.requested,coverage.received,coverage.unavailable].every(n=>Number.isInteger(n)&&n>=0&&n<=1020)&&coverage.requested===people.length&&coverage.received+coverage.unavailable===coverage.requested)publicReport.profileCoverage={requested:coverage.requested,received:coverage.received,unavailable:coverage.unavailable};
  const text=report.textCoverage;
  if(text?.version===1&&['total','unavailable','private','privateWithText','publicWithText','publicWithoutText','withPosts','budgetLimited','audited'].every(key=>Number.isInteger(text[key])&&text[key]>=0&&text[key]<=people.length)&&text.total===people.length&&text.unavailable+text.private+text.publicWithText+text.publicWithoutText===people.length&&text.privateWithText<=text.private&&text.withPosts<=text.publicWithText&&text.budgetLimited<=text.audited&&text.audited<=text.publicWithText+text.publicWithoutText){
   publicReport.textCoverage={version:1,total:text.total,unavailable:text.unavailable,private:text.private,privateWithText:text.privateWithText,publicWithText:text.publicWithText,publicWithoutText:text.publicWithoutText,withPosts:text.withPosts,budgetLimited:text.budgetLimited,audited:text.audited};
   if(Number.isInteger(text.withComments)&&text.withComments>=0&&text.withComments<=people.length)publicReport.textCoverage.withComments=text.withComments;
  }
  if(report.aiUsage?.provider==='openai'&&report.aiUsage?.model==='gpt-4.1-mini'&&Number.isInteger(report.aiUsage.calls)&&report.aiUsage.calls>=0)publicReport.ai={provider:'openai',model:'gpt-4.1-mini',calls:report.aiUsage.calls};
  if(['comments_and_likes','available_likes'].includes(report.scopeMode)&&Array.isArray(report.engagements?.comments)&&Array.isArray(report.engagements?.likes)){
   const comments=new Set<string>(report.engagements.comments),likes=new Set<string>(report.engagements.likes);
   const commentPeople=people.filter(person=>comments.has(person.username)),likePeople=people.filter(person=>likes.has(person.username));
   publicReport.engagement={likerLimit:publicReport.sampleSize===200?180:report.scopeMode==='available_likes'?1000:20,likerRecords:report.likerRecords,identifiedLikers:likePeople.length,unidentifiedLikers:report.unidentifiedLikers??0,commentPeople:commentPeople.length,bothPeople:people.filter(person=>comments.has(person.username)&&likes.has(person.username)).length,likersStatus:report.likersStatus};
   publicReport.cohorts={comments:summarize(commentPeople),likes:summarize(likePeople)};
  }
 }
 // Only aggregate values leave the server. Never return identities or evidence quotes.
 const target=Number(row.target_people),processed=Number(row.processed_people);
 const received=Number(row.profiles_received);
 const profileProgress=row.status==='profiles'&&Number.isInteger(target)&&target>0&&target<=1020&&Number.isInteger(received)&&received>=0&&received<=target?{completed:received,total:target}:undefined;
 const progress=Number.isInteger(target)&&target>0&&target<=1020&&Number.isInteger(processed)&&processed>=0&&processed<=target?{completed:processed,total:target}:undefined;
 // Financial details and internal stop messages belong to the admin endpoint.
 return {...row.has_replay===true?{hasDemographicReview:true}:{},...profileProgress?{profileProgress}:{},...progress?{progress}:{},id:row.id,url:row.url,status:finishedPending?'completed':row.status==='budget_stopped'?'manual_check_required':row.status,error:finishedPending||!row.error?null:'処理を停止しています。同じ分析を登録し直さず、管理者へお問い合わせください。',createdAt:row.created_at,report:publicReport};
}
export type LiveView=ReturnType<typeof liveView>;
