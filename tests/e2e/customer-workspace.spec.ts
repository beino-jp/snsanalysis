import {test,expect} from '@playwright/test';
import {createHmac,createHash} from 'node:crypto';
import pg from 'pg';
import {customerViewFixture} from '../fixtures/customer-view';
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
for(const width of [1440,375])test(`customer navigation and stored history at ${width}px have no recording tools or generated results`,async({page})=>{
 await page.setViewportSize({width,height:1000});let mutations=0;
 await page.route('**/api/live-analyses**',route=>{
  if(route.request().method()!=='GET'){mutations++;return route.abort();}
  return route.fulfill({json:[customerViewFixture('2026-11-27T10:00:00Z')]});
 });
 await page.goto('/analyze/demo');await expect(page).toHaveURL(/\/analyze$/);
 const nav=page.getByRole('navigation',{name:'ワークスペース'});
 await expect(nav.getByRole('link')).toHaveCount(2);
 await expect(nav.getByRole('link',{name:'投稿を分析する'})).toHaveAttribute('aria-current','page');
 await expect(page.getByLabel('Instagramの公開投稿URL')).toBeEditable();
 await expect(page.getByLabel('Instagramの公開投稿URL')).toHaveValue('');
 await expect(page.locator('body')).not.toContainText('録画用');
 await expect(page.locator('body')).not.toContainText('架空データ');
 await expect(page.locator('body')).not.toContainText('管理者メニュー');
 await page.screenshot({path:`test-results/customer-${width}-input.png`,fullPage:true});
 await nav.getByRole('link',{name:'分析履歴',exact:true}).click();
 await expect(page).toHaveURL(/\/analyze\/history$/);
 await expect(page.getByRole('heading',{name:'分析履歴',exact:true})).toBeVisible();
 await expect(page.getByRole('navigation').getByRole('link',{name:'分析履歴',exact:true})).toHaveAttribute('aria-current','page');
 await expect(page.getByLabel('Instagramの公開投稿URL')).toHaveCount(0);
 await expect(page.getByRole('status')).toHaveText('分析完了');
 const result=page.getByRole('region',{name:'分析結果'});
 await expect(result.getByText('旅行',{exact:true})).toBeVisible();
 await expect(result.getByText('分析対象',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:/再生|一時停止|工程を表示|停止表示/})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:`test-results/customer-${width}-history.png`,fullPage:true});
 await page.screenshot({path:`test-results/customer-${width}-viewport.png`});
 await page.reload();await expect(page.getByRole('status')).toHaveText('分析完了');expect(mutations).toBe(0);
 await page.getByRole('link',{name:'新しい投稿を分析',exact:true}).click();
 await expect(page).toHaveURL(/\/analyze$/);expect(mutations).toBe(0);
});
test('progress follows server status and does not advance or generate a report on a timer',async({page})=>{
 await page.clock.install();let status='queued',mutations=0;
 await page.route('**/api/live-analyses**',route=>{
  if(route.request().method()!=='GET'){mutations++;return route.abort();}
  const source=customerViewFixture('2026-11-27T10:00:00Z');
  return route.fulfill({json:[{...source,status,report:status==='completed'?source.report:null,error:status==='manual_check_required'?'処理を停止しました。管理者へ確認してください。':null}]});
 });
 await page.goto('/analyze/history');await expect(page.getByRole('status')).toHaveText('準備中');
 await page.clock.fastForward(20000);await expect(page.getByRole('status')).toHaveText('準備中');
 for(const [value,label]of [['acquiring','投稿・反応ユーザーを取得中'],['profiles','公開プロフィールを確認中'],['analyzing','属性・関心を分析中'],['completed','分析完了']]){
  status=value;await page.getByRole('button',{name:'状態を更新'}).click();await expect(page.getByRole('status')).toHaveText(label);
 }
 status='manual_check_required';await page.getByRole('button',{name:'状態を更新'}).click();
 await expect(page.getByRole('status')).toHaveText('管理者の確認が必要');
 await expect(page.getByRole('region',{name:'分析結果'})).toHaveCount(0);expect(mutations).toBe(0);
});
test('history loading and failures are distinct from empty results, with safe refresh recovery',async({page})=>{
 let mode:'loading'|'error'|'empty'|'result'='loading';let release:()=>void=()=>{};
 const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/api/live-analyses',async route=>{
  if(mode==='loading')await gate;
  if(mode==='error')return route.fulfill({status:503,json:{error:'fixture unavailable'}});
  return route.fulfill({json:mode==='result'?[customerViewFixture('2026-11-27T10:00:00Z')]:[]});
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
  if(route.request().url().endsWith('/quote'))return route.fulfill({json:{url:'https://www.instagram.com/p/FIXTURE_ONLY/',estimatedYen:227,estimateLimitYen:3000,ceilingYen:300,scope:'表示例',note:'fixture',canStart:true}});
  if(route.request().method()==='POST'){starts++;return route.abort();}
  return route.fulfill({json:[]});
 });
 await page.goto('/analyze');await page.getByLabel('Instagramの公開投稿URL').fill('https://www.instagram.com/p/FIXTURE_ONLY/');
 await page.getByRole('button',{name:'この案件で分析する'}).click();
 await expect(page.locator('main').getByRole('alert')).toContainText('開始の受付を確認できませんでした');
 await expect(page.getByRole('checkbox')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'この案件で分析する'})).toBeDisabled();
 await page.getByRole('button',{name:'状態を更新'}).click();expect(starts).toBe(1);
});
test('engagement cohorts and interest groups use distinct people and reset when a different report is selected',async({page})=>{
 const {liveView}=await import('../../src/server/live/view');
 const unknown={value:'不明',confidence:0,reason:'fixture-only',evidence:[]};
 const person=(username:string,values:string[])=>({username,status:'analyzed',gender:unknown,age:unknown,description:'fixture-only',interests:values.map(value=>({value,confidence:0.8,reason:'fixture-only',evidence:['fixture-only']}))});
 const row=liveView({id:'combined-fixture',url:'https://www.instagram.com/p/FIXTURE_ONLY/',created_at:'2026-11-27T10:00:00Z',status:'completed',actual_yen:12,report:{displayedLikes:500,displayedComments:30,commentRecords:2,uniqueCommenters:2,scopeMode:'comments_and_likes',likerRecords:2,unidentifiedLikers:0,likersStatus:'received',engagements:{likes:['both','like'],comments:['both','comment']},audience:{people:[person('both',['旅行','京都旅行']),person('like',['料理']),person('comment',['スキー'])]}}});
 const legacy={...customerViewFixture('2026-11-26T10:00:00Z'),id:'legacy-fixture'};let mutations=0;
 await page.route('**/api/live-analyses**',route=>{
  if(route.request().method()!=='GET'){mutations++;return route.abort();}
  return route.fulfill({json:[row,legacy]});
 });
 await page.goto('/analyze/history');
 const result=page.getByRole('region',{name:'分析結果'});
 await expect(result.getByRole('button',{name:'全体（重複を除く）3人'})).toHaveAttribute('aria-pressed','true');
 const travel=result.getByRole('region',{name:'旅行・お出かけ'});
 await expect(travel.getByRole('heading',{name:'旅行・お出かけ'})).toBeVisible();
 await expect(result.getByText('案件別評価は未実施')).toBeVisible();
 await expect(result.locator('table')).toHaveCount(2);
 await expect(result.getByText('判断できない',{exact:true}).first()).not.toBeVisible();
 await expect(travel.getByText('京都旅行',{exact:true})).not.toBeVisible();
 await travel.getByText('具体的な関心を見る').click();await expect(travel.getByText('京都旅行',{exact:true})).toBeVisible();
 await result.getByRole('button',{name:'いいねした人2人'}).click();
 await expect(result.getByRole('heading',{name:'食・料理',exact:true})).toBeVisible();
 await expect(result.getByRole('heading',{name:'スポーツ・運動',exact:true})).toHaveCount(0);
 await page.screenshot({path:'test-results/engagement-interests-1440.png',fullPage:true});
 await result.getByRole('button',{name:'コメントした人2人'}).click();
 await expect(result.getByRole('heading',{name:'スポーツ・運動',exact:true})).toBeVisible();
 await expect(result.getByRole('heading',{name:'食・料理',exact:true})).toHaveCount(0);
 await page.getByLabel('表示する分析').selectOption('legacy-fixture');
 await expect(result.getByText('この結果はコメントした人のみの分析です。',{exact:false})).toBeVisible();
 await expect(result.getByRole('button',{name:/いいねした人/})).toHaveCount(0);expect(mutations).toBe(0);
});
test('large-audience progress uses persisted counts and never advances by elapsed time alone',async({page})=>{
 await page.clock.install();let completed=300;
 await page.route('**/api/live-analyses',route=>route.fulfill({json:[{...customerViewFixture('2026-11-27T10:00:00Z'),status:'analyzing',report:null,progress:{completed,total:1020}}]}));
 await page.goto('/analyze/history');
 const bar=page.getByRole('progressbar',{name:'ユーザー判定の進み具合'});
 await expect(bar).toHaveAttribute('max','1020');await expect(bar).toHaveAttribute('value','300');
 await page.clock.fastForward(20000);await expect(bar).toHaveAttribute('value','300');
 completed=301;await page.getByRole('button',{name:'状態を更新'}).click();await expect(bar).toHaveAttribute('value','301');
});
