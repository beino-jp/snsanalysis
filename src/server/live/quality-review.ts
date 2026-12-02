import {z} from 'zod';
import {audiencePerson} from '../../domain/audience';
import {applySelfDescription} from '../../domain/self-description';

const replaySchema=z.object({version:z.literal(1),reference:z.string().datetime(),people:z.array(z.object({username:z.string().regex(/^[A-Za-z0-9_.]{1,30}$/),private:z.boolean(),sources:z.array(z.object({text:z.string().min(1).max(1500),publishedAt:z.string().datetime().nullable(),field:z.enum(['biography','display-name','post','comment'])}).strict()).max(21)}).strict().refine(p=>p.sources.reduce((n,s)=>n+s.text.length,0)<=1500&&(!p.private||p.sources.every(s=>s.field!=='post')))).max(1020)}).strict();

// Kept inside the owner-scoped report, under the existing 90-day deletion rule.
// No images, full display names or arbitrary provider fields; never client JSON.
export function qualityReplay(state:any){
 const names:string[]=state.names??[];
 // Do not reconstruct old prompts from a newer selector at completion. Each
 // actual input was recorded before its call, or with its no-call result.
 if(state.evidenceVersion!==2||names.some(name=>!Object.hasOwn(state.qualityInputs??{},name)))return undefined;
 return replaySchema.parse({version:1,reference:state.startedAt,people:names.map(username=>state.qualityInputs[username])});
}
export function reviewDemographics(report:any){
 const parsed=replaySchema.safeParse(report?.qualityReplay),audience=z.array(audiencePerson).max(1020).safeParse(report?.audience?.people);
 if(!parsed.success||!audience.success)return null;
 const replay=parsed.data,people=audience.data,names=new Set(people.map(p=>p.username));
 if(names.size!==people.length||replay.people.length!==people.length||new Set(replay.people.map(p=>p.username)).size!==people.length||replay.people.some(p=>!names.has(p.username)))return null;
 const sources=new Map(replay.people.map(p=>[p.username,p]));
 let changed=0,gender=0,age=0,comments=0;
 const reviewed=people.map(person=>{
  const input=sources.get(person.username)!;
  const next=applySelfDescription({...person,status:input.private?'private':person.status},input.sources,replay.reference);
  if(next.gender.value!==person.gender.value||next.age.value!==person.age.value)changed++;
  if(next.gender.value!=='不明')gender++;if(next.age.value!=='不明')age++;
  if(input.sources.some(s=>s.field==='comment'))comments++;
  return next;
 });
 return {reviewed,summary:{version:1 as const,people:reviewed.length,previousGender:people.filter(p=>p.gender.value!=='不明').length,previousAge:people.filter(p=>p.age.value!=='不明').length,reviewedGender:gender,reviewedAge:age,changed,withComments:comments}};
}
export function reviewQuality(report:any){
 return reviewDemographics(report)?.summary??null;
}
