import {test,expect} from '@playwright/test';
import {createHmac,createHash} from 'node:crypto';
import pg from 'pg';
import {recordingDemoResult} from '../../src/domain/recording-demo';
test.skip(process.env.E2E_LIVE_FIXTURES!=='true','Only the isolated local fixture Worker is supported.');
test.use({launchOptions:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:undefined});
const email='admin-fixture@example.test';
const sessionKey='auth-session:'+createHash('sha256').update(email).digest('hex');
function database(){
 const url=process.env.E2E_DATABASE_URL??'postgresql://reach:reach_local_test_only@127.0.0.1:55432/reach';
 if(!['localhost','127.0.0.1'].includes(new URL(url).hostname))throw Error('Local database required');
 return new pg.Client({connectionString:url});
}
test.beforeEach(async({context,baseURL})=>{
 if(!baseURL||!['localhost','127.0.0.1'].includes(new URL(baseURL).hostname))throw Error('Local Worker required');
 const db=database();await db.connect();
 try{await db.query('INSERT INTO settings(id,payload) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload',[sessionKey,JSON.stringify({version:'fixture-only'})]);}finally{await db.end();}
 const body=Buffer.from(JSON.stringify({email,version:'fixture-only',exp:Date.now()+600000})).toString('base64url');
 const sig=createHmac('sha256','local-smoke-only-32-character-signature-key').update(body).digest('hex');
 await context.addCookies([{name:'reach-session',value:body+'.'+sig,url:baseURL,httpOnly:true,sameSite:'Strict'}]);
});
test.afterEach(async()=>{const db=database();await db.connect();try{await db.query('DELETE FROM settings WHERE id=$1',[sessionKey]);}finally{await db.end();}});
for(const width of [1440,375])test(`recording rehearsal at ${width}px never calls analysis APIs and supports every stage, pause and reset`,async({page})=>{
 await page.setViewportSize({width,height:1000});await page.clock.install();
 let analysisCalls=0;
 await page.route('**/api/live-analyses**',route=>{analysisCalls++;return route.abort();});
 await page.goto('/analyze/demo');
 await expect(page.getByText('録画用デモ · 架空データ')).toBeVisible();
 await expect(page.getByLabel('Instagramの公開投稿URL')).toHaveAttribute('readonly','');
 await page.getByRole('button',{name:'対象と費用を確認する'}).click();
 await expect(page.getByText('今回の費用上限：300円')).toBeVisible();
 await page.screenshot({path:`test-results/recording-${width}-quote.png`,fullPage:true});
 await page.getByRole('checkbox').check();await page.getByRole('button',{name:'この内容で分析を始める'}).click();
 await expect(page.getByRole('status')).toHaveText('準備中');
 await page.getByRole('button',{name:'一時停止',exact:true}).click();
 await page.clock.fastForward(20000);await expect(page.getByRole('status')).toHaveText('準備中');
 for(const label of ['投稿・コメントを取得中','公開プロフィールを確認中','属性・関心を分析中','分析完了']){
  await page.getByRole('button',{name:'次の工程を表示'}).click();await expect(page.getByRole('status')).toHaveText(label);
  if(label==='属性・関心を分析中'){await page.screenshot({path:`test-results/recording-${width}-progress.png`,fullPage:true});await page.screenshot({path:`test-results/recording-${width}-viewport.png`});}
 }
 await expect(page.getByRole('heading',{name:'分析結果（架空データ）'})).toBeVisible();
 await expect(page.getByRole('region',{name:'分析結果'}).getByText('旅行',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:`test-results/recording-${width}-results.png`,fullPage:true});
 await page.getByRole('button',{name:'デモを最初に戻す'}).click();await expect(page.getByRole('status')).toHaveCount(0);
 await page.getByRole('button',{name:'対象と費用を確認する'}).click();await page.getByRole('checkbox').check();await page.getByRole('button',{name:'この内容で分析を始める'}).click();
 await page.clock.fastForward(3500);await expect(page.getByRole('status')).toHaveText('投稿・コメントを取得中');
 await page.getByRole('button',{name:'停止表示を確認'}).click();
 await expect(page.getByRole('status')).toHaveText('管理者の確認が必要');
 await expect(page.getByRole('button',{name:'次の工程を表示'})).toHaveCount(0);
 await page.clock.fastForward(30000);await expect(page.getByRole('status')).toHaveText('管理者の確認が必要');
 expect(analysisCalls).toBe(0);
 await page.reload();await expect(page.getByRole('status')).toHaveCount(0);expect(analysisCalls).toBe(0);
});
test('history loading and failures are distinct from empty results, with safe refresh recovery',async({page})=>{
 let mode:'loading'|'error'|'empty'|'result'='loading';let release:()=>void=()=>{};
 const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/api/live-analyses',async route=>{
  if(mode==='loading')await gate;
  if(mode==='error')return route.fulfill({status:503,json:{error:'fixture unavailable'}});
  return route.fulfill({json:mode==='result'?[recordingDemoResult('2026-11-27T10:00:00Z')]:[]});
 });
 await page.goto('/');await expect(page).toHaveURL(/\/analyze$/);
 await expect(page.getByText('分析の履歴を読み込み中…')).toBeVisible();
 await expect(page.getByRole('heading',{name:'最初の投稿を分析してみましょう'})).toHaveCount(0);
 mode='error';release();await expect(page.locator('main').getByRole('alert')).toContainText('最新の履歴を取得できませんでした');
 mode='empty';await page.getByRole('button',{name:'状態を更新'}).click();
 await expect(page.getByRole('heading',{name:'最初の投稿を分析してみましょう'})).toBeVisible();await expect(page.locator('main').getByRole('alert')).toHaveCount(0);
 mode='result';await page.getByRole('button',{name:'状態を更新'}).click();await expect(page.getByRole('status')).toHaveText('分析完了');
 mode='error';await page.getByRole('button',{name:'状態を更新'}).click();await expect(page.locator('main').getByRole('alert')).toContainText('最後に取得できた内容');
 await expect(page.getByRole('region',{name:'分析結果'})).toBeVisible();
});
test('an uncertain start offers only history reconciliation and never automatically repeats the paid POST',async({page})=>{
 let starts=0;
 await page.route('**/api/live-analyses**',route=>{
  if(route.request().url().endsWith('/quote'))return route.fulfill({json:{url:'https://www.instagram.com/p/FIXTURE_ONLY/',ceilingYen:300,scope:'表示例',note:'fixture',canStart:true}});
  if(route.request().method()==='POST'){starts++;return route.abort();}
  return route.fulfill({json:[]});
 });
 await page.goto('/analyze');await page.getByLabel('Instagramの公開投稿URL').fill('https://www.instagram.com/p/FIXTURE_ONLY/');
 await page.getByRole('button',{name:'対象と費用を確認する'}).click();await page.getByRole('checkbox').check();await page.getByRole('button',{name:'この内容で分析を始める'}).click();
 await expect(page.locator('main').getByRole('alert')).toContainText('開始の受付を確認できませんでした');
 await expect(page.getByRole('button',{name:'この内容で分析を始める'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'対象と費用を確認する'})).toBeDisabled();
 await page.getByRole('button',{name:'状態を更新'}).click();expect(starts).toBe(1);
});
