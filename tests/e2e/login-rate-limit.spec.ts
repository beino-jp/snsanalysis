import {test,expect} from '@playwright/test';
import pg from 'pg';
import {loginLimitKey} from '../../src/server/login-rate-limit';
test.skip(process.env.E2E_LIVE_FIXTURES!=='true','Requires the local fixture Worker and database.');
test.use({launchOptions:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:undefined});
test.beforeEach(({baseURL})=>{
 if(!baseURL||!['localhost','127.0.0.1'].includes(new URL(baseURL).hostname))throw Error('Local fixture server required');
});
test('workerd shares the IP counter for malformed input and ignores spoofed forwarded-for headers',async({request})=>{
 const connectionString=process.env.E2E_DATABASE_URL??'postgresql://reach:reach_local_only@127.0.0.1:5432/reach';
 if(!['localhost','127.0.0.1'].includes(new URL(connectionString).hostname))throw Error('Local fixture database required');
 const db=new pg.Client({connectionString});await db.connect();
 const id=loginLimitKey('ip','192.0.2.51','local-smoke-only-32-character-signature-key');
 try{
  await db.query('DELETE FROM settings WHERE id=$1',[id]);
  for(let i=0;i<31;i++){
   // Empty input can never reach Supabase authentication; only the local counter is exercised.
   const response=await request.post('/api/login',{headers:{host:'test.example.test',origin:'https://test.example.test','cf-connecting-ip':'192.0.2.51','x-forwarded-for':`198.51.100.${i+1}`},data:{}});
   expect(response.status()).toBe(i<30?401:429);
   expect(response.headers()['cache-control']).toBe('no-store');
   expect(response.headers()['set-cookie']).toBeUndefined();
   if(i===30)expect(Number(response.headers()['retry-after'])).toBeGreaterThan(0);
  }
  expect((await db.query('SELECT payload FROM settings WHERE id=$1',[id])).rows[0].payload.n).toBe(31);
 }finally{await db.query('DELETE FROM settings WHERE id=$1',[id]);await db.end();}
});
test('PC login shows a retry countdown and re-enables without automatically submitting credentials',async({page})=>{
 await page.clock.install();let requests=0;
 await page.route('**/api/login',async route=>{requests++;return route.fulfill({status:429,headers:{'Retry-After':'2'},json:{error:'時間をおいてお試しください。'}});});
 await page.goto('/login');
 await page.getByLabel('メールアドレス').fill('fixture@example.test');
 await page.getByLabel('パスワード').fill('fixture-password');
 await page.getByRole('button',{name:'ログイン',exact:true}).click();
 await expect(page.getByRole('button',{name:/再試行まで/})).toBeDisabled();
 // A background tab may resume much later: use elapsed time, not the number of timer callbacks.
 await page.clock.fastForward(60000);
 await expect(page.getByRole('button',{name:'ログイン',exact:true})).toBeEnabled();
 expect(requests).toBe(1);
});
