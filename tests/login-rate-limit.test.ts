import {afterAll,afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {query,db,withDatabaseUrl} from '../src/server/db';
import {consumeLoginAttempt,cleanupLoginAttempts,loginClientAddress,loginLimitKey} from '../src/server/login-rate-limit';
afterEach(()=>vi.unstubAllEnvs());
it('uses trusted Cloudflare metadata, normalizes IPv6 and ignores forwarded-for changes',()=>{
 vi.stubEnv('DEPLOY_TARGET','cloudflare');
 expect(loginClientAddress(new Headers({'cf-connecting-ip':'2001:0DB8:0:0:0:0:0:1','x-forwarded-for':'198.51.100.1'}))).toBe('[2001:db8::1]');
 expect(loginClientAddress(new Headers({'cf-connecting-ip':'2001:db8::1','x-forwarded-for':'198.51.100.2'}))).toBe('[2001:db8::1]');
 expect(loginClientAddress(new Headers({'x-forwarded-for':'198.51.100.3'}))).toBe('unavailable');
 vi.stubEnv('DEPLOY_TARGET','node');expect(loginClientAddress(new Headers({'cf-connecting-ip':'192.0.2.1'}))).toBe('unavailable');
});
it('HMACs identities with the existing secret and fails closed without a shared secret',async()=>{
 const key=loginLimitKey('email',' User@Example.test ','fixture-secret-for-counter-test');
 expect(key).toBe(loginLimitKey('email','user@example.test','fixture-secret-for-counter-test'));
 expect(key).not.toContain('user');expect(key).not.toContain('example');
 expect(key).not.toBe(loginLimitKey('email','user@example.test','another-fixture-secret'));
 vi.stubEnv('DEMO_AUTH','false');vi.stubEnv('SESSION_SECRET',undefined);
 await expect(consumeLoginAttempt(new Headers(),null)).rejects.toThrow('LOGIN_THROTTLE_UNAVAILABLE');
});
describe.skipIf(process.env.RUN_DB_TESTS!=='true')('shared login counters with PostgreSQL',()=>{
 let secret:string,email:string,keys:Set<string>;
 beforeEach(()=>{
  secret=`counter-fixture-${randomUUID()}`;email=`counter-${randomUUID()}@example.test`;keys=new Set();
  vi.stubEnv('NODE_ENV','test');vi.stubEnv('DEMO_AUTH','false');vi.stubEnv('DEPLOY_TARGET','cloudflare');vi.stubEnv('SESSION_SECRET',secret);
 });
 afterEach(async()=>{
  // Use the local database path for cleanup rather than a Worker binding.
  vi.stubEnv('DEPLOY_TARGET','node');
  await query('DELETE FROM settings WHERE id=ANY($1::text[])',[[...keys]]);
 });
 async function attempt(target:string|null=email,ip='192.0.2.1',forwarded='198.51.100.1'){
  const headers=new Headers({'cf-connecting-ip':ip,'x-forwarded-for':forwarded});
  keys.add(loginLimitKey('ip',loginClientAddress(headers),secret));
  if(target)keys.add(loginLimitKey('email',target,secret));
  // The database context models the Hyperdrive binding without contacting Cloudflare.
  return withDatabaseUrl(process.env.DATABASE_URL!,()=>consumeLoginAttempt(headers,target));
 }
 it('admits at most ten concurrent attempts for one normalized account across different IPs',async()=>{
  const results=await Promise.all(Array.from({length:12},(_,i)=>attempt(i%2?email.toUpperCase():email,`192.0.2.${i+1}`)));
  expect(results.filter(r=>r.allowed)).toHaveLength(10);
  expect(results.filter(r=>!r.allowed)).toHaveLength(2);
  for(const r of results.filter(r=>!r.allowed))expect(r.retryAfter).toBeGreaterThan(0);
  vi.stubEnv('DEPLOY_TARGET','node');
  const rows=await query('SELECT id,payload FROM settings WHERE id=ANY($1::text[])',[[...keys]]);
  expect(JSON.stringify(rows)).not.toContain(email);expect(JSON.stringify(rows)).not.toContain('192.0.2.');
 });
 it('limits rotating emails and spoofed forwarded headers from one trusted IP',async()=>{
  const results=[];
  for(let i=0;i<31;i++)results.push(await attempt(`fixture-${randomUUID()}@example.test`,'192.0.2.2',`198.51.100.${i+1}`));
  expect(results.filter(r=>r.allowed)).toHaveLength(30);expect(results[30].allowed).toBe(false);
 });
 it('retains counts across a fresh module load and resumes only when the fixed window expires',async()=>{
  for(let i=0;i<5;i++)expect((await attempt()).allowed).toBe(true);
  vi.resetModules();
  const fresh=await import('../src/server/login-rate-limit');
  const {withDatabaseUrl}=await import('../src/server/db');
  for(let i=0;i<5;i++)expect((await withDatabaseUrl(process.env.DATABASE_URL!,()=>fresh.consumeLoginAttempt(new Headers({'cf-connecting-ip':'192.0.2.1'}),email))).allowed).toBe(true);
  expect((await attempt()).allowed).toBe(false);
  vi.stubEnv('DEPLOY_TARGET','node');
  await query("UPDATE settings SET payload=jsonb_set(payload,'{expiresAt}',to_jsonb('2000-01-01T00:00:00.000Z'::text)) WHERE id=ANY($1::text[])",[[...keys]]);
  vi.stubEnv('DEPLOY_TARGET','cloudflare');expect((await attempt()).allowed).toBe(true);
 });
 it('deletes only expired rate counters and preserves sessions, link claims and live counters',async()=>{
  await attempt();vi.stubEnv('DEPLOY_TARGET','node');
  const account=loginLimitKey('email',email,secret);
  await query("UPDATE settings SET payload=jsonb_set(payload,'{expiresAt}',to_jsonb('2000-01-01T00:00:00.000Z'::text)) WHERE id=$1",[account]);
  const session=`auth-session:${randomUUID()}`,link=`auth-setup:${randomUUID()}`;keys.add(session);keys.add(link);
  for(const id of [session,link])await query('INSERT INTO settings(id,payload) VALUES($1,$2)',[id,JSON.stringify({expiresAt:'2000-01-01T00:00:00.000Z',version:'fixture-only'})]);
  await cleanupLoginAttempts();
  const ids=(await query('SELECT id FROM settings WHERE id=ANY($1::text[])',[[...keys]])).map(r=>r.id);
  expect(ids).not.toContain(account);expect(ids).toContain(session);expect(ids).toContain(link);
  expect(ids).toContain(loginLimitKey('ip','192.0.2.1',secret));
 });
});
afterAll(()=>db.end());
