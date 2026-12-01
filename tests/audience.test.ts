import {expect,it} from 'vitest';
import {groundPerson,audienceCounts} from '../src/domain/audience';
const f=(value:string,evidence:string[])=>({value,confidence:0.9,reason:'自己紹介の記述',evidence});
const sample=()=>({username:'sample',status:'analyzed',gender:f('不明',[]),age:f('30代',['30代です']),interests:[f('犬好き',['犬と暮らす']),f('旅行',['旅好き'])],description:'モデルの自由作文'});
it('removes unsupported interests and descriptions and preserves exact evidence',()=>{
 const p=groundPerson(sample(),'sample',['30代です。犬と暮らす'],false);
 expect(p.age.value).toBe('30代');expect(p.gender.value).toBe('不明');
 expect(p.interests.map(i=>i.value)).toEqual(['犬好き']);
 expect(p.description).not.toContain('自由作文');
 expect(audienceCounts([p],'age')).toEqual({'30代':1});
});
it('keeps private accounts with no public text unknown and rejects a different identity',()=>{
 expect(groundPerson({},'sample',[],true).status).toBe('private');
 expect(groundPerson({},'sample',[],false).status).toBe('insufficient');
 expect(()=>groundPerson(sample(),'another',['bio'],false)).toThrow();
});
it('grounds interests in a private account’s supplied public bio while retaining its private status',()=>{
 const p=groundPerson(sample(),'sample',['30代です。犬と暮らす'],true);
 expect(p.status).toBe('private');expect(p.age.value).toBe('30代');expect(p.interests.map(i=>i.value)).toEqual(['犬好き']);
 expect(p.description).not.toContain('判定対象外');
});
it('excludes sensitive classifications despite exact evidence and retains supported hobbies',()=>{
 const text='politics 宗教 health ethnicity sexuality 犬と暮らす';
 const p=groundPerson({...sample(),interests:[...['politics','ＰＯＬＩＴＩＣＳ','宗教','health','ethnicity','sexuality'].map(value=>f(value,[text])),f('犬好き',['犬と暮らす'])]},'sample',[text],false);
 expect(p.interests.map(i=>i.value)).toEqual(['犬好き']);
 expect(p.description).toBe('犬好きに関する公開記述あり');
});
it('also rejects sensitive findings hidden behind a general label or in its justification',()=>{
 const text='political views';
 const p=groundPerson({...sample(),interests:[f('関心分野',[text]),{...f('活動',[text]),reason:'religious beliefs'}]},'sample',[text],false);
 expect(p.interests).toEqual([]);expect(p.description).not.toContain('politic');
});
it('keeps a sports race distinct from an excluded race classification',()=>{
 const p=groundPerson({...sample(),interests:[f('スキー',['ski race']),f('race',['explicit text'])]},'sample',['ski race; explicit text'],false);
 expect(p.interests.map(i=>i.value)).toEqual(['スキー']);
});
