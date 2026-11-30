const username=/^[A-Za-z0-9_.]{1,30}$/;
function identity(value){
 if(typeof value!=='string'||!value)return null;
 if(username.test(value))return value.toLowerCase();
 let url;try{url=new URL(value);}catch{throw Error('PROFILE_OUTPUT_INVALID');}
 let path;try{path=decodeURIComponent(url.pathname);}catch{throw Error('PROFILE_OUTPUT_INVALID');}
 if(url.protocol!=='https:'||url.username||url.password||url.port||!['instagram.com','www.instagram.com'].includes(url.hostname)||!/^\/[A-Za-z0-9_.]{1,30}\/?$/.test(path))throw Error('PROFILE_OUTPUT_INVALID');
 return path.split('/')[1].toLowerCase();
}
// Item-level failures are documented Actor output, not evidence of a person's
// attributes. Never pair unidentified errors to people by output order.
export function profileRecords(items,names,{complete=true}={}){
 if(!Array.isArray(items)||!Array.isArray(names)||!names.every(n=>typeof n==='string'&&username.test(n))||new Set(names.map(n=>n.toLowerCase())).size!==names.length||items.length>names.length)throw Error('PROFILE_OUTPUT_INVALID');
 const requested=new Set(names.map(n=>n.toLowerCase())),records=new Map();let valid=0,unidentified=0,unidentifiedRecords=0;
 for(const row of items){
  if(!row||typeof row!=='object'||Array.isArray(row)){unidentifiedRecords++;continue;}
  const input=identity(row.inputUrl),identities=[row.username,row.url].filter(v=>v!=null&&v!=='').map(identity).filter(Boolean);
  if(input&&!requested.has(input))throw Error('PROFILE_OUTPUT_INVALID');
  const conflict=new Set(identities).size>1||identities.some(n=>!requested.has(n))||(input&&identities.some(n=>n!==input));
  if(conflict&&!input)throw Error('PROFILE_OUTPUT_INVALID');
  const name=input??identities[0],failed=conflict||!!row.error||!!row.errorDescription||(Array.isArray(row.requestErrorMessages)&&row.requestErrorMessages.length>0);
  if(!name){unidentifiedRecords++;if(failed)unidentified++;continue;}
  if(failed||!row.username||records.has(name)){records.set(name,{username:name,unavailable:true,private:false,biography:'',latestPosts:[]});}
  else{if(typeof row.username!=='string'||!username.test(row.username))throw Error('PROFILE_OUTPUT_INVALID');records.set(name,{...row,username:name,unavailable:false});}
 }
 if(complete)for(const name of requested)if(!records.has(name))records.set(name,{username:name,unavailable:true,private:false,biography:'',latestPosts:[]});
 valid=[...records.values()].filter(r=>!r.unavailable).length;
 return {items:[...records.values()],summary:{profileRecords:items.length,validProfileRecords:valid,unavailableProfiles:complete?names.length-valid:[...records.values()].filter(r=>r.unavailable).length,unidentifiedErrorRecords:unidentified,unidentifiedRecords}};
}
