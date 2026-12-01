import {expect,it} from 'vitest';
import {applySelfDescription,displaySelfDescription,type SelfSource} from '../src/domain/self-description';
import {profileInputs} from '../src/server/live/profile-text';
import {personPrompt} from '../src/server/live/person-prompt';
import {hasProfileText,aiRemainingEstimate} from '../src/server/live/ai-budget';
import type {AudiencePerson} from '../src/domain/audience';
const unknown={value:'不明' as const,confidence:0,reason:'',evidence:[]};
const person:AudiencePerson={username:'fixture',status:'analyzed',gender:unknown,age:unknown,interests:[],description:''};
const ref='2026-11-30T00:00:00Z';
const run=(text:string,field:SelfSource['field']='biography',publishedAt:string|null=null,reference=ref)=>applySelfDescription(person,[{text,field,publishedAt}],reference);
it.each(['30代女性で旅行と料理が趣味です','私は３０代女性で大阪在住です','30代女性ですが趣味は旅行です'])('retains explicit demographics joined to the author’s own description: %s',text=>{
 const result=run(text);expect(result).toMatchObject({gender:{value:'女性'},age:{value:'30代'}});
 expect(result.gender.evidence).toEqual([text]);expect(result.age.evidence).toEqual([text]);
});
it('uses an explicitly written age beside a display-name role without guessing gender or exposing the name',()=>{
 expect(displaySelfDescription('３０代ワーママPRIVATE_NAME')).toBe('３０代');
 expect(displaySelfDescription('PRIVATE_NAME｜25歳会社員')).toBe('25歳');
 expect(displaySelfDescription('30代ママ向け情報')).toBe('');
 expect(run(displaySelfDescription('３０代ワーママPRIVATE_NAME'),'display-name')).toMatchObject({gender:{value:'不明'},age:{value:'30代'}});
});
it.each(['30代女性で構成された旅行チームです','30代女性と旅行が趣味です','「30代女性で旅行が趣味です」','30代女性ではありません','30代女性で旅行が好きかもしれません'])('does not turn a group, quotation or uncertain/negative statement into self-description: %s',text=>{
 expect(run(text)).toMatchObject({gender:{value:'不明'},age:{value:'不明'}});
});
it.each([['女性。25歳。旅行好き','女性','20代'],['性別：男性。年齢：６２歳','男性','60代以上'],['３０代女性','女性','30代'],["I'm a woman.\nI am 28 years old",'女性','20代']])('recovers explicit self-description without model inference: %s',(text,gender,age)=>{
 const result=run(text);expect(result.gender.value).toBe(gender);expect(result.age.value).toBe(age);for(const q of [...result.gender.evidence,...result.age.evidence])expect(text).toContain(q);
});
it.each(['花子｜旅行好き','taro1998','ママ。娘8歳。息子20歳','妻は女性です。娘は25歳です','20代女性向けの商品','女性専用サロン','he/him 🧑🏻'])('does not predict gender or age from a name, role, third party or business target: %s',text=>{
 expect(run(text)).toMatchObject({gender:{value:'不明'},age:{value:'不明'}});
});
it('extracts only explicit notes from a display name and excludes private/unavailable profiles',()=>{
 expect(displaySelfDescription('PRIVATE_NAME｜３０代女性｜1998年生まれ')).toBe('３０代女性。1998年生まれ');
 expect(displaySelfDescription('PRIVATE_NAME｜女性向けサービス')).toBe('');
 const [profile]=profileInputs([{username:'fixture',fullName:'PRIVATE_NAME｜30代女性',biography:'趣味'.repeat(1000),latestPosts:[]}],true);
 expect(JSON.stringify(profile)).not.toContain('PRIVATE_NAME');expect(profile.selfDescription).toBe('30代女性');expect(profile.biography.length+profile.selfDescription!.length).toBe(1500);
 const prompt=personPrompt({scopeMode:'available_likes',profileInputs:[profile],startedAt:ref},'fixture');expect(prompt.sources.reduce((n,s)=>n+s.text.length,0)).toBe(1500);expect(prompt.formatted.messages[1].content).not.toContain('PRIVATE_NAME');
 expect(applySelfDescription(person,prompt.sources,ref)).toMatchObject({gender:{value:'女性'},age:{value:'30代'}});
 for(const flags of [{private:true},{unavailable:true}])expect(JSON.stringify(profileInputs([{username:'fixture',fullName:'PRIVATE_NAME｜30代女性',...flags}],true))).not.toContain('30代女性');
});
it('computes dated age at a fixed reference and does not force a birth-year decade boundary',()=>{
 expect(run('1998年生まれ').age.value).toBe('20代');expect(run('1996年生まれ').age.value).toBe('不明');
 expect(run('1996年12月20日生まれ').age.value).toBe('20代');expect(run('1996年1月20日生まれ').age.value).toBe('30代');
 expect(run('1996年2月30日生まれ').age.value).toBe('不明');
 expect(run('私は25歳です','post','2020-11-30T00:00:00Z').age.value).toBe('30代');
 expect(run('私は25歳です','post').age.value).toBe('不明');expect(run('25歳です','post','2020-11-30T00:00:00Z').age.value).toBe('不明');
 expect(run('1996年12月1日生まれ','biography',null,'2026-11-30T15:00:00Z').age.value).toBe('30代');
});
it('keeps contradictory self-descriptions unknown and does not change interests or the original input',()=>{
 const before=JSON.stringify(person),result=run('性別：女性。性別：男性。20代。40代');expect(result).toMatchObject({gender:{value:'不明'},age:{value:'不明'},interests:[]});expect(JSON.stringify(person)).toBe(before);
 expect(applySelfDescription({...person,status:'private'},[{text:'女性。25歳',publishedAt:null}],ref).status).toBe('private');
});
it('rejects model demographic guesses grounded only in a name or a family member',()=>{
 for(const text of ['PRIVATE_NAME','娘25歳','ママ','犬25歳','私は25歳の娘がいます','30代女性ではありません','私は25歳かもしれません']){
  const guessed={...person,gender:{value:'女性' as const,confidence:1,reason:'model guess',evidence:[text]},age:{value:'20代' as const,confidence:1,reason:'model guess',evidence:[text]}};
  expect(applySelfDescription(guessed,[{text,field:'biography',publishedAt:null}],ref)).toMatchObject({gender:{value:'不明'},age:{value:'不明'}});
 }
});
it('keeps display-name notes within the existing source-index and input limits',()=>{
 const inputs=profileInputs([{username:'fixture',fullName:'PRIVATE_NAME｜30代女性',biography:'自己紹介',latestPosts:Array.from({length:20},()=>({caption:'趣味の投稿'}))}],true);
 const prompt=personPrompt({scopeMode:'available_likes',profileInputs:inputs,startedAt:ref},'fixture');expect(prompt.sources).toHaveLength(21);expect(prompt.sources.reduce((n,s)=>n+s.text.length,0)).toBeLessThanOrEqual(1500);
 expect(prompt.sources[0].field).toBe('biography');expect(prompt.sources[1].field).toBe('display-name');expect(prompt.privateAccount).toBe(false);
});
it('reserves the AI allowance for profiles whose only usable text is an explicit display-name note',()=>{
 const profile={username:'fixture',selfDescription:'30代女性',biography:'',latestPosts:[]};expect(hasProfileText(profile)).toBe(true);expect(hasProfileText({...profile,private:true})).toBe(false);
 expect(aiRemainingEstimate({names:['fixture'],profileInputs:[profile],runs:[],aiCostUsd:0},0,1600,5000)).toBeGreaterThan(0);
});
