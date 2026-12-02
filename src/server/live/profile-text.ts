import {displaySelfDescription} from '../../domain/self-description';
// PostgreSQL jsonb rejects NUL and unpaired UTF-16 surrogates. Keep valid emoji
// intact and never introduce a broken surrogate by cutting at a size boundary.
export function publicText(value:unknown,limit:number){
 const text=String(value??'').replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]|\u0000/g,part=>part.length===2?part:'\uFFFD');
 const cut=text.slice(0,limit);
 return /[\uD800-\uDBFF]$/.test(cut)?cut.slice(0,-1):cut;
}
type InputAudit={version:1;availableCharacters:number;retainedCharacters:number;availablePosts:number;retainedPosts:number};
type PublicProfileInput={username:string;unavailable?:boolean;private:boolean;selfDescription?:string;biography:string;latestPosts:{caption:string;publishedAt:string|null}[];inputAudit?:InputAudit};
export function completeExcerpt(text:string,limit:number){
 if(text.length<=limit)return text;
 const prefix=publicText(text,limit),boundaries=[...prefix.matchAll(/[。\n!！?？;；]|\.(?=\s|$)/gu)];
 // A cut such as "私は30代" from "私は30代ではありません" is not evidence.
 const last=boundaries.at(-1);if(last)return prefix.slice(0,last.index!+last[0].length);
 // A long first sentence must not hide a later, complete self-description.
 // Select an unchanged span, never a truncated statement or a summary.
 let start=0;
 for(const end of [...text.matchAll(/[。\n!！?？;；]|\.(?=\s|$)/gu)].map(m=>m.index!+m[0].length).concat(text.length)){
  const sentence=text.slice(start,end);if(sentence.trim()&&sentence.length<=limit)return sentence;start=end;
 }
 return '';
}
// Share the existing 1,500-character allowance across the returned captions.
// Previously the first three or four long captions consumed the whole allowance.
// Keep contiguous original text (including negation), never an invented summary.
function shareText(texts:string[],budget:number){
 const retained=texts.map(()=>''),pending=new Set(texts.map((_,i)=>i));
 while(pending.size&&budget>0){
  const allowance=Math.max(1,Math.floor(budget/pending.size));let used=0;
  for(const i of pending){if(used>=budget)break;const next=publicText(texts[i],retained[i].length+Math.min(allowance,budget-used));used+=next.length-retained[i].length;retained[i]=next;if(next.length===texts[i].length)pending.delete(i);}
  if(!used)break;budget-=used;
 }
 const excerpts=retained.map((text,i)=>completeExcerpt(texts[i],text.length));
 // Reuse space left by sentence-safe clipping. A set of long first sentences
 // must retain those that fit, rather than dropping every caption at once.
 let free=retained.reduce((n,text,i)=>n+text.length-excerpts[i].length,0)+budget;
 const ends=texts.map(text=>[...new Set([...text.matchAll(/[。\n!！?？;；]|\.(?=\s|$)/gu)].map(m=>m.index!+m[0].length).concat(text.length))].sort((a,b)=>a-b));
 while(free>0){
  let used=0;
  for(const i of texts.map((_,i)=>i).sort((a,b)=>excerpts[a].length-excerpts[b].length)){
   const end=ends[i].find(end=>end>excerpts[i].length);
   if(end!==undefined&&end-excerpts[i].length<=free){const extra=end-excerpts[i].length;excerpts[i]=texts[i].slice(0,end);free-=extra;used+=extra;}
  }
  if(!used)break;
 }
 return excerpts;
}
export function profileInputs(items:any[],_expanded:boolean):PublicProfileInput[]{
 return items.map(p=>{
  if(typeof p.username!=='string'||!/^[A-Za-z0-9_.]{1,30}$/.test(p.username)||(p.latestPosts!=null&&!Array.isArray(p.latestPosts)))throw Error('PROFILE_OUTPUT_INVALID');
  const privateAccount=!!(p.private||p.isPrivate);
  if(p.unavailable===true)return {username:p.username.toLowerCase(),unavailable:true,private:false,biography:'',latestPosts:[]};
  const selfDescription=displaySelfDescription(p.fullName);
  // A private account can still publish its bio/name. Never retain its posts.
  const rawPosts=(privateAccount?[]:p.latestPosts??[]).slice(0,selfDescription?19:20).map((post:any)=>({caption:publicText(post?.caption,100000),publishedAt:typeof post?.timestamp==='string'&&Number.isFinite(Date.parse(post.timestamp))?new Date(post.timestamp).toISOString():null})).filter((post:any)=>post.caption.trim().length>0);
  // The shared allowance, rather than a second 400-character prefix cut, limits
  // captions. Long, complete sentences can now use otherwise unused space.
  const posts=rawPosts.map((post:any)=>({...post,caption:completeExcerpt(post.caption,1500)})).filter((post:any)=>post.caption.length>0);
  const fullBio=publicText(p.biography,100000);
  const biography=completeExcerpt(fullBio,posts.length?Math.min(500,1500-selfDescription.length):1500-selfDescription.length);
  const captions=shareText(posts.map((post:any)=>post.caption),1500-selfDescription.length-biography.length);
  const latestPosts=posts.map((post:any,i:number)=>({...post,caption:captions[i]})).filter((post:any)=>post.caption.length>0);
  const inputAudit:InputAudit={version:1,availableCharacters:selfDescription.length+fullBio.length+rawPosts.reduce((n:number,post:any)=>n+post.caption.length,0),retainedCharacters:selfDescription.length+biography.length+latestPosts.reduce((n:number,post:any)=>n+post.caption.length,0),availablePosts:rawPosts.length,retainedPosts:latestPosts.length};
  return {username:p.username.toLowerCase(),private:privateAccount,...selfDescription?{selfDescription}:{},biography,latestPosts,inputAudit};
 });
}
export function textCoverage(state:any){
 const names:string[]=state.names??[],inputs=new Map<string,any>((state.profileInputs??[]).map((p:any)=>[p.username,p]));
 const result={version:1 as const,total:names.length,unavailable:0,private:0,privateWithText:0,publicWithText:0,publicWithoutText:0,withPosts:0,withComments:0,budgetLimited:0,audited:0};
 const commenters=new Set(names.filter(name=>(state.evidenceVersion===2?state.comments??[]:[]).filter((c:any)=>c.username?.toLowerCase()===name&&typeof c.text==='string').slice(0,2).some((c:any)=>completeExcerpt(publicText(c.text,4000),400).trim())));
 for(const name of names){
  if(commenters.has(name))result.withComments++;
  const p=inputs.get(name);
  if(!p||p.unavailable){result.unavailable++;continue;}
  if(p.private){result.private++;if([p.biography,p.selfDescription].some(text=>typeof text==='string'&&text.trim()))result.privateWithText++;continue;}
  if([p.biography,p.selfDescription,...(p.latestPosts??[]).map((post:any)=>post.caption)].some(text=>typeof text==='string'&&text.trim()))result.publicWithText++;else result.publicWithoutText++;
  if(p.latestPosts?.length)result.withPosts++;
  if(p.inputAudit?.version===1){result.audited++;if(p.inputAudit.availableCharacters>p.inputAudit.retainedCharacters)result.budgetLimited++;}
 }
 return result;
}
export function profileCoverage(state:any){
 const names:string[]=state.names??[],received=new Set((state.profileInputs??[]).filter((p:any)=>!p.unavailable).map((p:any)=>p.username));
 const count=names.filter(name=>received.has(name)).length;
 return {requested:names.length,received:count,unavailable:names.length-count};
}
