import {afterAll,describe,expect,it} from 'vitest';
import {publicText,profileInputs,textCoverage} from '../src/server/live/profile-text';
import {query,db} from '../src/server/db';
it('preserves complete emoji and avoids splitting them at each text budget boundary',()=>{
 expect(publicText('a'.repeat(399)+'😀',400)).toBe('a'.repeat(399));
 expect(publicText('a'.repeat(398)+'😀',400)).toBe('a'.repeat(398)+'😀');
 const [p]=profileInputs([{username:'fixture',biography:'a'.repeat(1499)+'😀',latestPosts:[{caption:'😀x'}]}],true);
 expect(p.biography.length+p.latestPosts.reduce((n,post)=>n+post.caption.length,0)).toBeLessThanOrEqual(1500);expect(p.latestPosts[0].caption).toBe('😀x');
 expect(publicText('a\0b\uD800c\uDC00d',100)).toBe('a�b�c�d');
 expect(publicText('写真📷・旅行',100)).toBe('写真📷・旅行');
});
it('validates a whole page and retains only public bio and explicit name notes for private accounts',()=>{
 expect(()=>profileInputs([{username:'good',biography:'fixture'},{username:'bad',latestPosts:{}}],true)).toThrow('PROFILE_OUTPUT_INVALID');
 const p=profileInputs([{username:'private',private:true,fullName:'PRIVATE_NAME｜30代女性',biography:'公開自己紹介',latestPosts:[{caption:'PRIVATE_POST'}]}],true)[0];
 expect(p).toMatchObject({private:true,selfDescription:'30代女性',biography:'公開自己紹介',latestPosts:[]});expect(JSON.stringify(p)).not.toMatch(/PRIVATE_NAME|PRIVATE_POST/);
});
it.each([true,false])('shares the 1500-character input budget across returned captions (expanded %s)',expanded=>{
 const [p]=profileInputs([{username:'fixture',biography:'自己紹介',latestPosts:Array.from({length:20},(_,i)=>({caption:`投稿${i}：旅行に行きました。`+'旅行の説明。'.repeat(100),timestamp:'2026-11-01T00:00:00Z'}))}],expanded);
 expect(p.latestPosts).toHaveLength(20);expect(p.latestPosts[19].caption).toContain('投稿19：');
 expect(p.biography.length+p.latestPosts.reduce((n,post)=>n+post.caption.length,0)).toBeLessThanOrEqual(1500);
 expect(p.latestPosts.every(post=>post.publishedAt==='2026-11-01T00:00:00.000Z')).toBe(true);
 expect(p.inputAudit?.retainedCharacters).toBeLessThan(p.inputAudit!.availableCharacters);
});
it('does not manufacture a positive self-description by cutting off its negative suffix',()=>{
 const [p]=profileInputs([{username:'fixture',biography:'紹介。'.repeat(495)+'私は30代ではありません',latestPosts:Array.from({length:20},()=>({caption:'私は30代ではありません。'+'長い紹介'.repeat(200)}))}],true);
 expect(p.biography.endsWith('私は30代')).toBe(false);expect(p.latestPosts.every(post=>!post.caption.endsWith('私は30代'))).toBe(true);
});
it('uses spare sentence-clipping space instead of losing every long caption',()=>{
 const [p]=profileInputs([{username:'fixture',biography:'自己紹介',latestPosts:Array.from({length:20},()=>({caption:'旅行の話'.repeat(60)+'。'}))}],true);
 expect(p.latestPosts.length).toBeGreaterThanOrEqual(5);expect(p.latestPosts.length).toBeLessThan(20);
 expect(p.latestPosts.every(post=>post.caption==='旅行の話'.repeat(60)+'。')).toBe(true);
 expect(p.biography.length+p.latestPosts.reduce((n,post)=>n+post.caption.length,0)).toBeLessThanOrEqual(1500);
});
it('keeps mixed-length sentence redistribution within the shared budget and original text',()=>{
 for(let i=0;i<128;i++){
  const original=Array.from({length:1+i%20},(_,j)=>({caption:`公開${j}：`+'旅行📷。'.repeat(1+(i+j*7)%100)}));
  const [p]=profileInputs([{username:'fixture',fullName:'PRIVATE_NAME｜30代女性',biography:'紹介。'.repeat(i%200),latestPosts:original}],true);
  expect((p.selfDescription?.length??0)+p.biography.length+p.latestPosts.reduce((n,post)=>n+post.caption.length,0)).toBeLessThanOrEqual(1500);
  for(const post of p.latestPosts)expect(original.some(source=>source.caption.startsWith(post.caption))).toBe(true);
 }
});
it('records disjoint source availability counts, never treating all private profiles as textless',()=>{
 const profiles=profileInputs([{username:'open',biography:'旅行',latestPosts:[{caption:'旅行へ'}]},{username:'empty'},{username:'locked',private:true,biography:'公開自己紹介',latestPosts:[{caption:'PRIVATE_POST'}]},{username:'locked_empty',private:true},{username:'missing',unavailable:true}],true);
 const coverage=textCoverage({names:['open','empty','locked','locked_empty','missing','not_returned'],profileInputs:profiles});
 expect(coverage).toMatchObject({total:6,publicWithText:1,publicWithoutText:1,private:2,privateWithText:1,unavailable:2,withPosts:1,audited:2,budgetLimited:0});
 expect(coverage.private+coverage.unavailable+coverage.publicWithText+coverage.publicWithoutText).toBe(coverage.total);
 expect(JSON.stringify(coverage)).not.toMatch(/username|旅行|PRIVATE/);
});
describe.skipIf(process.env.RUN_DB_TESTS!=='true')('PostgreSQL JSONB text compatibility',()=>{
 it('reproduces the old boundary failure and stores bounded profile text including malformed source characters',async()=>{
  const raw=('a'.repeat(399)+'😀').slice(0,400);
  await expect(query('SELECT $1::jsonb',[JSON.stringify({text:raw})])).rejects.toMatchObject({code:'22P02'});
  const values=profileInputs([{username:'fixture',biography:'a'.repeat(1499)+'😀',latestPosts:[{caption:'\0x\uD800'}]}],true);
  expect((await query('SELECT $1::jsonb AS value',[JSON.stringify(values)]))[0].value).toEqual(values);
  expect((await query('SELECT $1::jsonb AS value',[JSON.stringify({text:publicText('a\0b\uD800c',100)})]))[0].value).toEqual({text:'a�b�c'});
 });
});
afterAll(()=>db.end());
it('retains a complete long sentence and a later short sentence instead of silently dropping their captions',()=>{
 const long='公開旅行の話'.repeat(100)+'。';
 const [profile]=profileInputs([{username:'fixture',biography:'',latestPosts:[{caption:long,timestamp:'2026-11-01T00:00:00Z'}]}],true);
 expect(profile.latestPosts[0].caption).toBe(long);expect(profile.latestPosts[0].caption.length).toBeGreaterThan(400);
 const [later]=profileInputs([{username:'fixture',biography:'x'.repeat(2000)+'。私は25才です。',latestPosts:[]}],true);
 expect(later.biography).toBe('私は25才です。');
});
