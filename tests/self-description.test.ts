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
 const [profile]=profileInputs([{username:'fixture',fullName:'PRIVATE_NAME｜30代女性',biography:'趣味。'.repeat(1000),latestPosts:[]}],true);
 expect(JSON.stringify(profile)).not.toContain('PRIVATE_NAME');expect(profile.selfDescription).toBe('30代女性');expect(profile.biography.length+profile.selfDescription!.length).toBeLessThanOrEqual(1500);
 const prompt=personPrompt({scopeMode:'available_likes',profileInputs:[profile],startedAt:ref},'fixture');expect(prompt.sources.reduce((n,s)=>n+s.text.length,0)).toBe(profile.biography.length+profile.selfDescription!.length);expect(prompt.formatted.messages[1].content).not.toContain('PRIVATE_NAME');
 expect(applySelfDescription(person,prompt.sources,ref)).toMatchObject({gender:{value:'女性'},age:{value:'30代'}});
 expect(JSON.stringify(profileInputs([{username:'fixture',fullName:'PRIVATE_NAME｜30代女性',unavailable:true}],true))).not.toContain('30代女性');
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
 for(const text of ['PRIVATE_NAME','娘25歳','ママ','犬25歳','私は25歳の娘がいます','30代女性ではありません','私は25歳かもしれません','I am not 25 years old','私は25歳ですか','「私は25歳です」']){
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
 const profile={username:'fixture',selfDescription:'30代女性',biography:'',latestPosts:[]};expect(hasProfileText(profile)).toBe(true);expect(hasProfileText({...profile,private:true})).toBe(true);
 expect(aiRemainingEstimate({names:['fixture'],profileInputs:[profile],runs:[],aiCostUsd:0},0,1600,5000)).toBeGreaterThan(0);
});
it.each([['大阪在住の32歳女性です','女性','30代'],['私は32歳の会社員です','不明','30代'],['Age: 29','不明','20代'],["I'm a 29 year old female",'女性','20代'],['30代女性の会社員です','女性','30代']])('recognizes explicit self introductions without model guesses: %s',(text,gender,age)=>{
 const result=run(text);expect(result.gender.value).toBe(gender);expect(result.age.value).toBe(age);
});
it('analyzes public profile text for a private account while excluding private captions at every boundary',()=>{
 const [profile]=profileInputs([{username:'fixture',private:true,fullName:'PRIVATE_NAME｜30代女性',biography:'私は30代女性です。趣味は旅行です。',latestPosts:[{caption:'PRIVATE_POST 私は60歳です'}]}],true);
 const prompt=personPrompt({scopeMode:'available_likes',profileInputs:[profile],startedAt:ref},'fixture');
 expect(prompt.privateAccount).toBe(true);expect(prompt.texts).toContain(profile.biography);expect(JSON.stringify(prompt)).not.toMatch(/PRIVATE_NAME|PRIVATE_POST|60歳/);
 const result=applySelfDescription({...person,status:'private'},prompt.sources,ref);expect(result).toMatchObject({status:'private',gender:{value:'女性'},age:{value:'30代'}});
 expect(hasProfileText(profile)).toBe(true);expect(aiRemainingEstimate({names:['fixture'],profileInputs:[profile],runs:[],aiCostUsd:0},0,1600,5000)).toBeGreaterThan(0);
 const privatePostsOnly={...profile,biography:'',selfDescription:undefined,latestPosts:[{caption:'PRIVATE_POST'}]};
 expect(hasProfileText(privatePostsOnly)).toBe(false);expect(personPrompt({profileInputs:[privatePostsOnly]},'fixture').texts).toEqual([]);
 expect(run('娘が大阪在住の32歳女性です')).toMatchObject({gender:{value:'不明'},age:{value:'不明'}});
 expect(run('友達が大阪在住の32歳女性です')).toMatchObject({gender:{value:'不明'},age:{value:'不明'}});
 expect(run('彼は大阪在住の32歳男性です')).toMatchObject({gender:{value:'不明'},age:{value:'不明'}});
});

it.each([
 ['30 歳 女性です','女性','30代'],['(25才)','不明','20代'],['年齢：２５才','不明','20代'],['Gender：female','女性','不明'],['Age：29','不明','20代'],
 ['誕生日：1990/3/21','不明','30代'],['1990.3.21生まれ','不明','30代'],['𝟛𝟘代女性','女性','30代'],['女です','女性','不明'],
])('recognizes typography and explicit birth/age formats without name or image guesses: %s',(text,gender,age)=>{
 const result=run(text);expect(result.gender.value).toBe(gender);expect(result.age.value).toBe(age);
 for(const quote of [...result.gender.evidence,...result.age.evidence])expect(text).toContain(quote);
});
it('preserves original supplementary-plane numerals and rejects third-party ages in names',()=>{
 expect(displaySelfDescription('𝟛𝟘代ワーママPRIVATE_NAME')).toBe('𝟛𝟘代');
 expect(displaySelfDescription('PRIVATE_NAME｜娘(25歳)')).toBe('');
 expect(displaySelfDescription('PRIVATE_NAME｜娘(𝟛𝟘代女性)')).toBe('');
 expect(run(displaySelfDescription('𝟛𝟘代ワーママPRIVATE_NAME'),'display-name').age.value).toBe('30代');
});
it('can recover explicit demographics after an incomplete model response without claiming model success',()=>{
 const input={...person,status:'insufficient' as const};
 const result=applySelfDescription(input,[{text:'年齢：25才。性別：女性',field:'biography',publishedAt:null}],ref);
 expect(result).toMatchObject({status:'analyzed',gender:{value:'女性'},age:{value:'20代'},interests:[]});
 expect(applySelfDescription(input,[],ref).status).toBe('insufficient');
});
it('requires dated, first-person comments and never treats the post author as the commenter',()=>{
 expect(run('私は25歳です','comment',ref).age.value).toBe('20代');
 for(const [text,stamp]of [['25歳ですね',ref],['私は25歳です',null],['娘は25才です',ref],['あなたは30歳の女性です',ref]] as const)expect(run(text,'comment',stamp)).toMatchObject({gender:{value:'不明'},age:{value:'不明'}});
});
it('retains spaced display-name ages without breaking original offsets or date slashes',()=>{
 expect(displaySelfDescription('PRIVATE_NAME / ３０ 歳 女性')).toBe('３０ 歳 女性');
 expect(displaySelfDescription('𝟛𝟘 歳ワーママPRIVATE_NAME')).toBe('𝟛𝟘 歳');
 expect(displaySelfDescription('PRIVATE_NAME｜1990/3/21生まれ')).toBe('1990/3/21生まれ');
});
it('accepts a full labeled Japanese birth date but rejects invalid or conflicting birthdays',()=>{
 expect(run('生年月日：１９９０年３月２１日').age.value).toBe('30代');
 expect(run('誕生日：1990年2月30日').age.value).toBe('不明');
 expect(run('生年月日：1990年3月21日。生年：2008年').age.value).toBe('不明');
});
it.each([['【性別】女性。年齢：満32歳','女性','30代'],['２６歳・女性','女性','20代'],['男性 / 40代後半','男性','40代'],['30代女子です','女性','30代'],["I'm in my 40s",'不明','40代'],['1996年12月生まれ','不明','20代'],['私は今日で36歳になりました','不明','30代']])('reads a complete explicit profile statement: %s',(text,gender,age)=>{
 expect(run(text)).toMatchObject({gender:{value:gender},age:{value:age}});
});
it.each(['30代女子向け','女性 / 25歳の娘','「26歳・女性」','1996年13月生まれ','私は今日で25歳になりますか','40代男子募集','男性 / 40代後半ではありません'])('keeps ambiguous or third-party profile statements unknown: %s',text=>{
 expect(run(text)).toMatchObject({gender:{value:'不明'},age:{value:'不明'}});
});
it.each([['平成8年生まれ','不明'],['昭和60年生まれ','40代'],['25 y/o','20代'],['息子は25 y/o','不明']])('resolves a written age or era year only when unambiguous: %s',(text,age)=>{
 expect(run(text).age.value).toBe(age);
});
