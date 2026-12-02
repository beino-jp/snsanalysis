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
  let started=false,starts=0,quotes=0;
  const sharedUrl='https://www.instagram.com/p/FIXTURE_ONLY/?bqrl=fixture_share&igsh=fixture_share';
  // All paid-facing API calls are intercepted. No real provider is contacted by this test.
  await page.route('**/api/live-analyses**',async route=>{
    const r=route.request();
    if(r.url().endsWith('/quote')){quotes++;expect(r.postDataJSON().url).toBe(sharedUrl);return route.fulfill({json:{scopeMode:'available_likes',url:'https://www.instagram.com/p/FIXTURE_ONLY/',canStart:true,scope:'投稿1件・コメント最大20件・プロフィール最大20人',note:'根拠がなければ不明です。'}});}
    if(r.method()==='POST'){expect(r.postDataJSON()).toMatchObject({scopeMode:'available_likes',url:'https://www.instagram.com/p/FIXTURE_ONLY/'});starts++;started=true;return route.fulfill({json:{id:'fixture-analysis'}});}
    return route.fulfill({json:started?[{id:'fixture-analysis',url:'https://www.instagram.com/p/FIXTURE_ONLY/',status:'completed',estimatedYen:227,estimateLimitYen:3000,ceilingYen:300,actualYen:11,costUsd:0.0352,error:null,createdAt:'2026-11-27T10:00:00Z',report:{displayedLikes:100,displayedComments:50,commentRecords:3,uniqueCommenters:3,analyzedPeople:2,gender:{'不明':2},age:{'不明':2},interestPeople:1,interests:[{label:'旅行',count:1}],privatePeople:1,insufficientPeople:0}}]:[]});
  });
  await page.goto('/analyze');
  await expect(page.getByRole('heading',{name:'投稿に反応した人を分析する'})).toBeVisible();
  const letters=page.locator('.analysis-sidebar .brand-wordmark>span');
  const left=await letters.nth(0).boundingBox(),right=await letters.nth(1).boundingBox();
  expect(left&&right&&left.x+left.width<=right.x+0.5).toBeTruthy();
  await page.screenshot({path:`test-results/brief-input-${viewport.width}.png`,fullPage:true});
  await page.getByLabel('Instagramの公開投稿URL').fill(sharedUrl);
  await expect(page.getByText('Instagramのシェアからコピーした投稿URLを、そのまま貼り付けられます。',{exact:false})).toBeVisible();
  await expect(page.getByLabel('広告案件の要件')).toHaveValue('');
  await expect(page.getByLabel('広告案件の要件')).toHaveAttribute('placeholder',/例：親子向け/);
  await page.getByText('条件を詳しく書く記入例を見る',{exact:true}).click();
  await expect(page.locator('.analysis-brief-example')).toContainText('過去365日以内');
  await expect(page.locator('.analysis-brief-example')).toContainText('観戦・スケートボード・ローラースケートと区別');
  await page.getByText('条件を詳しく書く記入例を見る',{exact:true}).click();
  await expect(page.getByRole('button',{name:'この案件で分析する'})).toBeDisabled();
  await page.getByLabel('広告案件の要件').fill('旅行のPR');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('button',{name:'この案件で分析する'}).click();
  await expect(page.getByRole('status')).toHaveText('分析完了');
  await expect(page.getByLabel('Instagramの公開投稿URL')).toHaveValue('https://www.instagram.com/p/FIXTURE_ONLY/');
  const results=page.getByRole('region',{name:'分析結果'});
  await expect(results.getByRole('heading',{name:'性別・年代'})).toBeVisible();
  await expect(results.getByText('旅行',{exact:true})).toBeVisible();
  await expect(results.getByText('この結果には趣味に基づく参考分布の集計がありません。')).toBeVisible();
  await expect(results.getByText('今回の利用額（円換算目安）')).toHaveCount(0);
  expect(starts).toBe(1);expect(quotes).toBe(1);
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
 await page.getByLabel('広告案件の要件').fill('旅行のPR');
 await page.getByRole('button',{name:'この案件で分析する'}).click();
 await expect(page.locator('main').getByRole('alert')).toContainText('現在は新しい分析を受け付けられません');
 await expect(page.getByRole('checkbox')).toHaveCount(0);
 expect(starts).toBe(0);
});
test('an estimate above 3000 yen never sends a start request and requirements stay editable',async({page,context,baseURL})=>{
 await fixtureSession(context,baseURL);let starts=0;
 await page.route('**/api/live-analyses**',route=>{
  if(route.request().url().endsWith('/quote'))return route.fulfill({status:400,json:{error:'現在の条件では分析を開始できません。管理者へお問い合わせください。'}});
  if(route.request().method()==='POST'){starts++;return route.abort();}
  return route.fulfill({json:[]});
 });
 await page.goto('/analyze');
 await page.getByLabel('Instagramの公開投稿URL').fill('https://www.instagram.com/p/FIXTURE_ONLY/');
 await page.getByLabel('広告案件の要件').fill('旅行のPR');
 await page.getByLabel('広告案件の要件').fill('旅行商品の告知。旅行に関心のある人へ届いているかを確認したい。');
 await page.getByRole('button',{name:'この案件で分析する'}).click();
 await expect(page.locator('main').getByRole('alert')).toContainText('現在の条件では分析を開始できません');
 expect(await page.locator('main').innerText()).not.toMatch(/円|USD|費用|予算|料金/);
 expect(starts).toBe(0);await expect(page.getByLabel('広告案件の要件')).toBeEditable();
 await expect(page.getByRole('checkbox')).toHaveCount(0);
});

for(const width of [1440,375])test(`200-person check keeps its selection through quote and one start at ${width}px`,async({page,context,baseURL})=>{
 await fixtureSession(context,baseURL);await page.setViewportSize({width,height:1000});let starts=0,quotes=0;
 const url='https://www.instagram.com/p/FIXTURE_ONLY/',brief='旅行のPR';
 await page.route('**/api/live-analyses**',route=>{
  const request=route.request();
  if(request.url().endsWith('/quote')){quotes++;expect(request.postDataJSON()).toMatchObject({sampleSize:200,url,campaignBrief:brief});return route.fulfill({json:{url,scopeMode:'available_likes',sampleSize:200,scope:'200人上限',note:'fixture',canStart:true}});}
  if(request.method()==='POST'){starts++;expect(request.postDataJSON()).toMatchObject({sampleSize:200,scopeMode:'available_likes',url,campaignBrief:brief});return route.fulfill({json:{id:'sample-fixture'}});}
  return route.fulfill({json:[]});
 });
 await page.goto('/analyze?sample=200&url='+encodeURIComponent(url)+'&brief='+encodeURIComponent(brief));
 await expect(page.getByLabel('分析する人数')).toHaveValue('200');await expect(page.getByLabel('Instagramの公開投稿URL')).toHaveValue(url);await expect(page.getByLabel('広告案件の要件')).toHaveValue(brief);
 await expect(page.locator('.analysis-scope-note')).toContainText('いいね最大180人');await expect(page.locator('.analysis-scope-note')).toContainText('200人未満');
 expect(starts).toBe(0);await page.getByRole('button',{name:'200人上限で検証する'}).click();
 await expect(page.getByText('開始の受付は完了しています。最新の履歴を確認中です。開始ボタンをもう一度押す必要はありません。')).toBeVisible();expect(starts).toBe(1);expect(quotes).toBe(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('a stale quote cannot silently turn a requested 200-person check into 1000 people',async({page,context,baseURL})=>{
 await fixtureSession(context,baseURL);let starts=0;
 await page.route('**/api/live-analyses**',route=>{
  if(route.request().url().endsWith('/quote'))return route.fulfill({json:{url:'https://www.instagram.com/p/FIXTURE_ONLY/',scopeMode:'available_likes',scope:'旧応答',note:'fixture',canStart:true}});
  if(route.request().method()==='POST'){starts++;return route.abort();}return route.fulfill({json:[]});
 });
 await page.goto('/analyze?sample=200');await page.getByLabel('Instagramの公開投稿URL').fill('https://www.instagram.com/p/FIXTURE_ONLY/');await page.getByLabel('広告案件の要件').fill('旅行のPR');
 await page.getByRole('button',{name:'200人上限で検証する'}).click();await expect(page.getByRole('alert').filter({hasText:'分析する人数を確認できませんでした'})).toContainText('分析する人数を確認できませんでした');expect(starts).toBe(0);
});

test('stops the selected analysis from history and keeps it stopped after reloading',async({page,context,baseURL})=>{
 await fixtureSession(context,baseURL);
 const url='https://www.instagram.com/p/FIXTURE_ONLY/';
 const rows=[{id:crypto.randomUUID(),createdAt:new Date().toISOString(),status:'analyzing',url,report:null,error:null}];
 let stops=0;
 await page.route('**/api/live-analyses**',async route=>{
   if(route.request().method()==='POST'){
     expect(new URL(route.request().url()).pathname).toBe('/api/live-analyses/'+rows[0].id+'/cancel');
     stops++;rows[0].status='cancelled';
     return route.fulfill({json:{ok:true}});
   }
   return route.fulfill({json:rows});
 });
 await page.goto('/analyze/history');
 await page.getByRole('button',{name:'分析を停止する'}).click();
 await expect(page.getByRole('status').filter({hasText:'停止済み'})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('status').filter({hasText:'停止済み'})).toBeVisible();
 await expect(page.getByRole('button',{name:'分析を停止する'})).toHaveCount(0);
 expect(stops).toBe(1);
});
