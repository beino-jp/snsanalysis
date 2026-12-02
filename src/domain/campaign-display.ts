// Display-only migration for English plans already stored by the previous
// planner. Never rewrite IDs, qualifiers, findings or scoring in the database.
export function campaignDisplay(c:{id:string;label:string;requirement:string;kind?:string;withinDays?:number|null}){
 const japanese=(text:string)=>/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(text);
 const label=c.label.trim(),requirement=c.requirement.trim();
 const aliases:Record<string,string>={
  'interest in ice skating':'アイススケートへの関心',
  'user has shown interest in ice skating':'アイススケートへの関心を示す公開記述',
  'connection with couples or families with children':'カップル・子連れとの接点',
  'user has connections or interactions with couples or families with children':'カップル・子連れの人とのつながりや交流を示す公開記述',
  'ice skating experience within past 365 days':'過去365日のアイススケート体験',
  'user has personally ice skated within the past 365 days, excluding experiences limited to spectating, skateboarding, or roller skating':'過去365日以内の本人のアイススケート滑走体験。観戦・スケートボード・ローラースケートだけの体験は除く',
  'interest in travel':'旅行への関心',
 };
 const lookup=(text:string)=>{const key=text.toLowerCase().replace(/[.!。]$/u,'');return Object.hasOwn(aliases,key)?aliases[key]:undefined;};
 const fallback=!japanese(label)&&!lookup(label)||!japanese(requirement)&&!lookup(requirement);
 return {label:japanese(label)?label:lookup(label)??`条件${c.id.slice(1)}の確認`,requirement:japanese(requirement)?requirement:lookup(requirement)??'入力した広告案件の要件に基づく確認条件です。',...fallback?{displayNote:'保存済みの条件名を日本語で表示できないため、正確な条件は入力した広告案件の要件をご確認ください。'}:{}};
}
