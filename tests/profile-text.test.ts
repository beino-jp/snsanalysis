import {afterAll,describe,expect,it} from 'vitest';
import {publicText,profileInputs} from '../src/server/live/profile-text';
import {query,db} from '../src/server/db';
it('preserves complete emoji and avoids splitting them at each text budget boundary',()=>{
 expect(publicText('a'.repeat(399)+'😀',400)).toBe('a'.repeat(399));
 expect(publicText('a'.repeat(398)+'😀',400)).toBe('a'.repeat(398)+'😀');
 const [p]=profileInputs([{username:'fixture',biography:'a'.repeat(1499)+'😀',latestPosts:[{caption:'😀x'}]}],true);
 expect(p.biography).toHaveLength(1499);expect(p.latestPosts).toEqual([]);
 expect(publicText('a\0b\uD800c\uDC00d',100)).toBe('a�b�c�d');
 expect(publicText('写真📷・旅行',100)).toBe('写真📷・旅行');
});
it('validates a whole page before retaining it and excludes private text',()=>{
 expect(()=>profileInputs([{username:'good',biography:'fixture'},{username:'bad',latestPosts:{}}],true)).toThrow('PROFILE_OUTPUT_INVALID');
 expect(profileInputs([{username:'private',private:true,biography:'PRIVATE',latestPosts:[{caption:'PRIVATE'}]}],false)[0]).toMatchObject({biography:'',latestPosts:[]});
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
