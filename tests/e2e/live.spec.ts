import {test,expect,type BrowserContext} from '@playwright/test';
import {createHmac,createHash} from 'node:crypto';
import pg from 'pg';
test.skip(process.env.E2E_LIVE_FIXTURES!=='true','Requires a local Worker with explicitly configured fake credentials.');
test.use({launchOptions:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:undefined});
async function fixtureSession(context:BrowserContext,baseURL:string|undefined){
  if(!baseURL||!['127.0.0.1','localhost'].includes(new URL(baseURL).hostname))throw Error('Local fixture server required');
  const connectionString=process.env.E2E_DATABASE_URL??'postgresql://reach:reach_local_only@127.0.0.1:5432/reach';
  if(!['localhost','127.0.0.1'].includes(new URL(connectionString).hostname))throw Error('Local fixture database required');
  const db=new pg.Client({connectionString});
  await db.connect();
  try{await db.query('INSERT INTO settings(id,payload) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload',['auth-session:'+createHash('sha256').update('smoke@example.test').digest('hex'),JSON.stringify({version:'fixture-only'})]);}finally{await db.end();}
  const body=Buffer.from(JSON.stringify({version:'fixture-only',email:'smoke@example.test',exp:Date.now()+600000})).toString('base64url');
  const sig=createHmac('sha256','local-smoke-only-32-character-signature-key').update(body).digest('hex');
  await context.addCookies([{name:'reach-session',value:body+'.'+sig,url:baseURL,httpOnly:true,sameSite:'Strict'}]);
}
for(const viewport of [{width:375,height:812},{width:1440,height:1000}])test(`URL, campaign requirements and aggregate results at ${viewport.width}px`,async({page,context,baseURL})=>{
  await fixtureSession(context,baseURL);
  await page.setViewportSize(viewport);
  let started=false,starts=0;
  // All paid-facing API calls are intercepted. No real provider is contacted by this test.
  await page.route('**/api/live-analyses**',async route=>{
    const r=route.request();
    if(r.url().endsWith('/quote'))return route.fulfill({json:{scopeMode:'available_likes',url:'https://www.instagram.com/p/FIXTURE_ONLY/',estimatedYen:227,estimateLimitYen:3000,ceilingYen:300,scope:'投稿1件・コメント最大20件・プロフィール最大20人',note:'根拠がなければ不明です。'}});
    if(r.method()==='POST'){expect(r.postDataJSON().scopeMode).toBe('available_likes');starts++;started=true;return route.fulfill({json:{id:'fixture-analysis'}});}
    return route.fulfill({json:started?[{id:'fixture-analysis',url:'https://www.instagram.com/p/FIXTURE_ONLY/',status:'completed',estimatedYen:227,estimateLimitYen:3000,ceilingYen:300,actualYen:11,costUsd:0.0352,error:null,createdAt:'2026-11-27T10:00:00Z',report:{displayedLikes:100,displayedComments:50,commentRecords:3,uniqueCommenters:3,analyzedPeople:2,gender:{'不明':2},age:{'不明':2},interestPeople:1,interests:[{label:'旅行',count:1}],privatePeople:1,insufficientPeople:0}}]:[]});
  });
  await page.goto('/analyze');
  await expect(page.getByRole('heading',{name:'投稿に反応した人を分析する'})).toBeVisible();
  await page.getByLabel('Instagramの公開投稿URL').fill('https://www.instagram.com/p/FIXTURE_ONLY/');
  await expect(page.getByLabel('広告案件の要件')).toHaveValue(/アイススケート/);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('button',{name:'この案件で分析する'}).click();
  await expect(page.getByRole('status')).toHaveText('分析完了');
  const results=page.getByRole('region',{name:'分析結果'});
  await expect(results.getByRole('heading',{name:'性別・年代'})).toBeVisible();
  await expect(results.getByText('旅行',{exact:true})).toBeVisible();
  await expect(results.getByText('年代を確認できる記述はありませんでした。')).toBeVisible();
  await expect(results.getByText('今回の利用額（円換算目安）')).toHaveCount(0);
  expect(starts).toBe(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.reload();
  await expect(page.getByRole('status')).toHaveText('分析完了');expect(starts).toBe(1);
  await page.screenshot({path:`test-results/live-${viewport.width}.png`,fullPage:true});
});
test('insufficient monthly capacity is shown before execution and never sends a start request',async({page,context,baseURL})=>{
 await fixtureSession(context,baseURL);
 let starts=0;
 await page.route('**/api/live-analyses**',async route=>{
  if(route.request().url().endsWith('/quote'))return route.fulfill({json:{url:'https://www.instagram.com/p/FIXTURE_ONLY/',estimatedYen:227,estimateLimitYen:3000,ceilingYen:300,canStart:false,scope:'投稿1件・コメント最大20件',note:'根拠がなければ不明です。'}});
  if(route.request().method()==='POST'){starts++;return route.abort();}
  return route.fulfill({json:[]});
 });
 await page.goto('/analyze');
 await page.getByLabel('Instagramの公開投稿URL').fill('https://www.instagram.com/p/FIXTURE_ONLY/');
 await page.getByRole('button',{name:'この案件で分析する'}).click();
 await expect(page.locator('main').getByRole('alert')).toContainText('現在は新しい分析を受け付けられません');
 await expect(page.getByRole('checkbox')).toHaveCount(0);
 expect(starts).toBe(0);
});
test('an estimate above 3000 yen never sends a start request and requirements stay editable',async({page,context,baseURL})=>{
 await fixtureSession(context,baseURL);let starts=0;
 await page.route('**/api/live-analyses**',route=>{
  if(route.request().url().endsWith('/quote'))return route.fulfill({json:{url:'https://www.instagram.com/p/FIXTURE_ONLY/',estimatedYen:3001,estimateLimitYen:3000,ceilingYen:300,canStart:true}});
  if(route.request().method()==='POST'){starts++;return route.abort();}
  return route.fulfill({json:[]});
 });
 await page.goto('/analyze');
 await page.getByLabel('Instagramの公開投稿URL').fill('https://www.instagram.com/p/FIXTURE_ONLY/');
 await page.getByLabel('広告案件の要件').fill('旅行商品の告知。旅行に関心のある人へ届いているかを確認したい。');
 await page.getByRole('button',{name:'この案件で分析する'}).click();
 await expect(page.locator('main').getByRole('alert')).toContainText('推定費用が3,000円を超える');
 expect(starts).toBe(0);await expect(page.getByLabel('広告案件の要件')).toBeEditable();
 await expect(page.getByRole('checkbox')).toHaveCount(0);
});
