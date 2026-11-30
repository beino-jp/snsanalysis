const namePattern=/^[A-Za-z0-9_.]{1,30}$/;
export type EngagementIdentity={username:string|null;userId?:string};
export function engagementIdentity(value:unknown,userId?:unknown):EngagementIdentity{
 if(value!==null&&value!==undefined&&(typeof value!=='string'||!namePattern.test(value)))throw Error('ENGAGEMENT_FORMAT_INVALID');
 return {username:typeof value==='string'?value.toLowerCase():null,...(typeof userId==='string'&&/^\d{1,40}$/.test(userId)?{userId}:{} )};
}
export function mergeEngagements(comments:EngagementIdentity[],likes:EngagementIdentity[],owner:string,ownerId?:string,limit=40){
 if(!namePattern.test(owner))throw Error('POST_OWNER_MISSING');
 const own=owner.toLowerCase();
 const records=[...comments,...likes].filter(row=>row.username!==own&&(!ownerId||row.userId!==ownerId));
 const idForName=new Map<string,string>(),nameForId=new Map<string,string>();
 for(const row of records){
  if(!row.username||!row.userId)continue;
  const old=idForName.get(row.username);if(old&&old!==row.userId)throw Error('ENGAGEMENT_IDENTITY_CONFLICT');
  idForName.set(row.username,row.userId);nameForId.set(row.userId,row.username);
 }
 const canonical=(row:EngagementIdentity)=>{
  if(row.username===own||(ownerId&&row.userId===ownerId))return null;
  const id=row.userId??(row.username?idForName.get(row.username):undefined);
  return id?nameForId.get(id)??null:row.username;
 };
 const commentNames=[...new Set(comments.map(canonical).filter((name):name is string=>name!==null))];
 const likerNames=[...new Set(likes.map(canonical).filter((name):name is string=>name!==null))];
 const names=[...new Set([...commentNames,...likerNames])];
 if(names.length>limit)throw Error('ENGAGEMENT_LIMIT_EXCEEDED');
 return {names,comments:commentNames,likes:likerNames,both:commentNames.filter(name=>likerNames.includes(name)),unidentifiedLikers:likes.filter(row=>row.username!==own&&(!ownerId||row.userId!==ownerId)&&!canonical(row)).length};
}
