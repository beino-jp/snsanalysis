import {displaySelfDescription} from '../../domain/self-description';
// PostgreSQL jsonb rejects NUL and unpaired UTF-16 surrogates. Keep valid emoji
// intact and never introduce a broken surrogate by cutting at a size boundary.
export function publicText(value:unknown,limit:number){
 const text=String(value??'').replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]|\u0000/g,part=>part.length===2?part:'\uFFFD');
 const cut=text.slice(0,limit);
 return /[\uD800-\uDBFF]$/.test(cut)?cut.slice(0,-1):cut;
}
type PublicProfileInput={username:string;unavailable?:boolean;private:boolean;selfDescription?:string;biography:string;latestPosts:{caption:string;publishedAt:string|null}[]};
export function profileInputs(items:any[],expanded:boolean):PublicProfileInput[]{
 return items.map(p=>{
  if(typeof p.username!=='string'||!/^[A-Za-z0-9_.]{1,30}$/.test(p.username)||(p.latestPosts!=null&&!Array.isArray(p.latestPosts)))throw Error('PROFILE_OUTPUT_INVALID');
  const privateAccount=!!(p.private||p.isPrivate);
  let remaining=privateAccount?0:expanded?1500:Infinity;
  const retain=(value:unknown,limit:number)=>{const text=publicText(value,Math.min(limit,remaining));remaining-=text.length;return text;};
  if(p.unavailable===true)return {username:p.username.toLowerCase(),unavailable:true,private:false,biography:'',latestPosts:[]};
  const selfDescription=privateAccount?'':displaySelfDescription(p.fullName);remaining-=selfDescription.length;
  return {username:p.username.toLowerCase(),private:privateAccount,...selfDescription?{selfDescription}:{},biography:retain(p.biography,1500),latestPosts:(p.latestPosts??[]).slice(0,20).map((post:any)=>({caption:retain(post?.caption,400),publishedAt:typeof post?.timestamp==='string'&&Number.isFinite(Date.parse(post.timestamp))?new Date(post.timestamp).toISOString():null})).filter((post:any)=>post.caption.length>0)};
 });
}
export function profileCoverage(state:any){
 const names:string[]=state.names??[],received=new Set((state.profileInputs??[]).filter((p:any)=>!p.unavailable).map((p:any)=>p.username));
 const count=names.filter(name=>received.has(name)).length;
 return {requested:names.length,received:count,unavailable:names.length-count};
}
