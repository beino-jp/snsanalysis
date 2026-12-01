import type {AudiencePerson} from './audience';
export type SelfSource={text:string;publishedAt:string|null;field?:'biography'|'display-name'|'post'};
const digits=(text:string)=>text.replace(/[０-９]/g,c=>String(c.charCodeAt(0)-0xff10));
const parts=(text:string)=>text.split(/[。\n;；|｜、,]|\.(?=\s|$)/u).map(p=>p.trim()).filter(Boolean);
const thirdParty=/(?:娘|息子|子供|子ども|夫|妻|彼女|友人|犬|猫|ペット|お客様|向け|募集|対象|限定|専用|daughter|\bson\b|wife|husband|client|customer|\b(?:pet|dog|cat)s?\b)/iu;
const ownPrefix=/^(?:私は|わたしは|僕は|ぼくは|自分は|性別\s*[:：]|年齢\s*[:：]|生年月日\s*[:：]|生年\s*[:：]|I\s+am\s+|I['’]m\s+|gender\s*:\s*|age\s*:\s*|DOB\s*:\s*)\s*/iu;
const note=/^(?:(?:年齢\s*[:：]\s*)?\d{1,3}歳(?:の)?(?:女性|男性)?|[1-9]0代(?:前半|後半)?(?:の)?(?:女性|男性)?|(?:性別\s*[:：]\s*)?(?:女性|男性)|\d{4}年(?:\d{1,2}月\d{1,2}日)?(?:生まれ|生))(?:です)?$/u;
// Retain explicit self-description notes only, never the person's given name.
export function displaySelfDescription(value:unknown){
 if(typeof value!=='string')return '';
 return value.slice(0,300).split(/[|｜/・()（）【】\n]/u).map(t=>{
  const text=t.trim(),normalized=digits(text);
  if(text.length>100||thirdParty.test(normalized))return '';
  if(note.test(normalized))return text;
  const statement=selfStatement(normalized);
  if(note.test(statement)&&normalized.includes(statement)){const at=normalized.indexOf(statement);return text.slice(at,at+statement.length);}
  // A role does not establish age/gender. Only retain the age explicitly written
  // before it; never send the remaining display name as demographic evidence.
  const age=/^(?:[1-9]0代(?:前半|後半)?|\d{1,3}歳)(?=(?:ワーママ|ワーパパ|ママ|パパ|会社員|社会人|学生|主婦|主夫))/u.exec(normalized);
  return age?text.slice(0,age[0].length):'';
 }).filter(Boolean).slice(0,3).join('。').slice(0,120);
}
function selfStatement(text:string){
 // Only known self-introduction grammar; never scan for an age anywhere in prose.
 const local=/^[\p{Script=Han}\p{Script=Katakana}ーA-Za-z]{1,25}(?:在住|出身|勤務)の((?:[1-9]0代|\d{1,3}歳)(?:の)?(?:女性|男性)?)(?:です)?[!！]?$/u.exec(text);
 if(local&&!/[「」『』“”"?？]|では|じゃ|かもしれ|らしい/u.test(text))return local[1];
 const role=/^((?:[1-9]0代(?:前半|後半)?|\d{1,3}歳)(?:の)?(?:女性|男性)?)(?:の)?(?:会社員|社会人|大学生|学生|ワーママ|ワーパパ|主婦|主夫)(?:です)?[!！]?$/u.exec(text);
 if(role)return role[1];
 // Recognize an explicit opening statement joined to the writer's own hobby or
 // location. Do not search arbitrary names, quoted speech or third-party prose.
 const joined=/^((?:(?:[1-9]0代(?:前半|後半)?|\d{1,3}歳)(?:の)?(?:女性|男性)?|女性|男性))(?:です(?:が)?|で)(.+)$/u.exec(text);
 if(!joined)return text;
 const rest=joined[2].trim();
 if(/女性|男性|\d.*(?:歳|代)|[「」『』“”"?？]|では|じゃ|かもしれ|らしい/u.test(rest))return text;
 return /^(?:.{1,60}が(?:趣味|好き)(?:です)?[!！]?|趣味は.{1,60}(?:です)?[!！]?|.{1,30}在住(?:です)?[!！]?)$/u.test(rest)?joined[1]:text;
}
function date(value:string|null){
 if(!value)return null;const stamp=Date.parse(value);if(!Number.isFinite(stamp))return null;
 const d=new Date(stamp+9*60*60*1000);return {y:d.getUTCFullYear(),m:d.getUTCMonth()+1,d:d.getUTCDate()};
}
type Day=NonNullable<ReturnType<typeof date>>;
const years=(birth:Day,ref:Day)=>ref.y-birth.y-(ref.m<birth.m||ref.m===birth.m&&ref.d<birth.d?1:0);
const band=(n:number):AudiencePerson['age']['value']=>n<10||n>120?'不明':n>=60?'60代以上':`${Math.floor(n/10)*10}代` as AudiencePerson['age']['value'];
const bands=(low:number,high:number)=>new Set(Array.from({length:Math.max(0,Math.min(121,high-low+1))},(_,i)=>band(low+i)));
function ageValues(text:string,source:SelfSource,ref:Day|null,birthHint:boolean,ageHint=false){
 const born=/^(\d{4})年(?:(\d{1,2})月(\d{1,2})日)?(?:生まれ|生)(?:です)?$/u.exec(text)
  ??/^(?:born\s+(?:in\s+)?)(\d{4})(?:[-/](\d{1,2})[-/](\d{1,2}))?\.?$/iu.exec(text)
  ??(birthHint?/^(\d{4})(?:年|[-/](\d{1,2})[-/](\d{1,2}))?$/u.exec(text):null);
 if(born){
  if(!ref)return new Set(['不明']);const y=Number(born[1]);
  if(born[2]){const m=Number(born[2]),d=Number(born[3]),check=new Date(Date.UTC(y,m-1,d));if(check.getUTCFullYear()!==y||check.getUTCMonth()+1!==m||check.getUTCDate()!==d)return new Set(['不明']);return new Set([band(years({y,m,d},ref))]);}
  return bands(ref.y-y-1,ref.y-y);
 }
 const decade=/^([1-9]0)代(前半|後半)?(?:の)?(?:女性|男性)?(?:です)?$/u.exec(text);
 const exact=/^(?:a\s+)?(?:女性|男性)?\s*(\d{1,3})(?:歳|\s+years?\s+old|[- ]year[- ]old)(?:の)?\s*(?:女性|男性|woman|man|female|male)?(?:です|だよ|だ|になりました|になった)?[.!！]?$/iu.exec(text)
  ??(ageHint?/^(\d{1,3})$/u.exec(text):null);
 if(!decade&&!exact)return null;
 const at=source.field==='post'?date(source.publishedAt):ref;
 if(!at||!ref)return new Set(['不明']);
 const elapsed=years(at,ref);if(elapsed<0)return new Set(['不明']);
 const extra=at.m===ref.m&&at.d===ref.d?0:1;
 const low=Number((decade??exact)![1])+elapsed+(decade?.[2]==='後半'?5:0);
 return bands(low,low+(decade?(decade[2]?4:9):0)+extra);
}
function genderValue(text:string,own:boolean){
 const full=/^(?:\d{1,3}歳|[1-9]0代(?:前半|後半)?)?(?:の)?(女性|男性)(?:です|だよ|だ|として|である)?[.!！]?$/u.exec(text);
 if(full)return full[1] as '女性'|'男性';
 const english=/^(?:a\s+)?\d{1,3}(?:\s+years?\s+old|[- ]year[- ]old)\s+(woman|man|female|male)[.!！]?$/iu.exec(text);
 if(english)return /^(woman|female)$/i.test(english[1])?'女性':'男性';
 if(/^(?:woman|female)$/iu.test(text))return '女性';if(/^(?:man|male)$/iu.test(text))return '男性';
 if(own){const jp=/^(女性|男性|女|男)(?:です|だよ|だ|として|である)?(?:[。.!！]|$)/u.exec(text);if(jp)return jp[1]==='女性'||jp[1]==='女'?'女性':'男性';
  const en=/^(?:a\s+)?(?:(?:\d{1,3}[- ]year[- ]old)\s+)?(woman|man|female|male)(?:[.!]|$)/iu.exec(text);if(en)return /^(woman|female)$/i.test(en[1])?'女性':'男性';}
 return null;
}
type Candidate={values:Set<string>;quote:string};
function resolve(candidates:Candidate[],kind:'gender'|'age'){
 if(!candidates.length)return null;
 let values=new Set(candidates[0].values);for(const c of candidates)values=new Set([...values].filter(v=>c.values.has(v)));
 const value=values.size===1?[...values][0]:'不明';
 return value==='不明'?{value:'不明',confidence:0,reason:'本人の記述だけでは一つの値に確定できません',evidence:[]}:{value,confidence:1,reason:kind==='age'?'本人の年齢・生年の記述を分析基準日で確認':'本人が明記した性別',evidence:[...new Set(candidates.map(c=>c.quote))].slice(0,3)};
}
export function applySelfDescription(person:AudiencePerson,sources:SelfSource[],reference:string){
 if(person.status==='insufficient')return person;
 const ref=date(reference),genders:Candidate[]=[],ages:Candidate[]=[];
 for(const source of sources)for(const quote of parts(source.text)){
  if(person.status==='private'&&source.field==='post')continue;
  if(quote.length>500)continue;
  const normalized=digits(quote),prefix=ownPrefix.exec(normalized),own=!!prefix;
  if(source.field==='post'&&!own||thirdParty.test(normalized)||/(?:では(?:ありません|ない|なく)|じゃ(?:ありません|ない)|かもしれ(?:ない|ません)|らしい)/u.test(normalized))continue;
  const text=selfStatement(normalized.replace(ownPrefix,'').trim());
  const gender=genderValue(text,own);if(gender)genders.push({values:new Set([gender]),quote});
  const age=ageValues(text,source,ref,!!prefix&&/生年|DOB/iu.test(prefix[0]),!!prefix&&/年齢|age/iu.test(prefix[0]));if(age)ages.push({values:age,quote});
 }
 const gender=resolve(genders,'gender'),age=resolve(ages,'age');
 const unknown={value:'不明' as const,confidence:0,reason:'本人の明示的な性別記述がありません',evidence:[]};
 const unknownAge={...unknown,reason:'本人の明示的な年齢・生年記述がありません'};
 return {...person,gender:(gender??unknown) as AudiencePerson['gender'],age:(age??unknownAge) as AudiencePerson['age']};
}
