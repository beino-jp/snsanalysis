import type {SelfSource} from '../../domain/self-description';
import {completeExcerpt,publicText} from './profile-text';

// One shared, provider-free definition of the actual model/rule input. Keep the
// existing 1,500 characters and source indices 0..20, including own comments.
export function publicSources(state:any,username:string){
 if(typeof username!=='string')return {sources:[] as SelfSource[],texts:[] as string[],privateAccount:false};
 const profile=state.profileInputs?.find((p:any)=>p.username===username);
 // In-flight older analyses retain their original paid-call/input contract.
 const comments=(state.evidenceVersion===2?state.comments??[]:[]).filter((c:any)=>c.username?.toLowerCase()===username.toLowerCase()&&typeof c.text==='string').slice(0,2).map((c:any)=>({text:completeExcerpt(publicText(c.text,4000),400),publishedAt:validTimestamp(c.publishedAt),field:'comment' as const})).filter((s:SelfSource)=>s.text.trim());
 const note=!profile?.unavailable&&typeof profile?.selfDescription==='string'?publicText(profile.selfDescription,120):'';
 let remaining=1500-note.length-comments.reduce((n:number,s:SelfSource)=>n+s.text.length,0);
 const bio=profile?.unavailable?'':completeExcerpt(publicText(profile?.biography??'',100000),remaining);remaining-=bio.length;
 const sources:SelfSource[]=[...bio?[{text:bio,publishedAt:null,field:'biography' as const}]:[],...note?[{text:note,publishedAt:null,field:'display-name' as const}]:[],...comments];
 if(!profile?.unavailable&&!profile?.private)for(const post of profile?.latestPosts??[]){
  if(sources.length>=21||remaining<=0)break;
  const text=completeExcerpt(publicText(post.caption,100000),remaining);if(!text.trim())continue;
  sources.push({text,publishedAt:validTimestamp(post.publishedAt),field:'post'});remaining-=text.length;
 }
 return {sources,texts:sources.map(s=>s.text),privateAccount:!!profile?.private};
}
export function validTimestamp(value:unknown):string|null{
 if(typeof value!=='string'||!Number.isFinite(Date.parse(value)))return null;
 const iso=new Date(value).toISOString();return /^\d{4}-/u.test(iso)?iso:null;
}
