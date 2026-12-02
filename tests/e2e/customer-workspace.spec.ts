import {test,expect,type Page} from '@playwright/test';
import {ICE_CAMPAIGN_BRIEF} from '../../src/domain/live-campaign';
async function inputAnalysis(page:Page,url:string){await page.getByLabel('Instagramの公開投稿URL').fill(url);await page.getByLabel('広告案件の要件').fill(ICE_CAMPAIGN_BRIEF);}
import {createHmac,createHash} from 'node:crypto';
import pg from 'pg';
import {customerViewFixture} from '../fixtures/customer-view';
import {prOutcomeFixture} from '../fixtures/pr-outcome';
import {matchedAudienceFixture} from '../fixtures/matched-audience';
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
 await expect(result.getByLabel('分析対象の範囲')).toBeVisible();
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
 await page.goto('/analyze');await inputAnalysis(page,'https://www.instagram.com/p/FIXTURE_ONLY/');
 await page.getByRole('button',{name:'この案件で分析する'}).click();
 await expect(page.locator('main').getByRole('alert')).toContainText('開始の受付を確認できませんでした');
 await expect(page.getByRole('checkbox')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'この案件で分析する'})).toBeDisabled();
 await page.getByRole('button',{name:'状態を更新'}).click();expect(starts).toBe(1);
});
test('a confirmed new start stays selected while history still returns the old completed analysis',async({page})=>{
 const old=customerViewFixture('2026-11-27T10:00:00Z'),id='confirmed-new-fixture';let starts=0,visible=false;
 const pending={...old,id,status:'queued',report:null,createdAt:'2026-12-01T01:00:00Z'};
 await page.route('**/api/live-analyses**',route=>{
  if(route.request().url().endsWith('/quote'))return route.fulfill({json:{url:old.url,scopeMode:'available_likes',estimatedYen:227,ceilingYen:3000,canStart:true}});
  if(route.request().method()==='POST'){starts++;return route.fulfill({json:{id}});}
  return route.fulfill({json:visible?[pending,old]:[old]});
 });
 await page.goto('/analyze');await expect(page.getByRole('status')).toHaveText('分析完了');
 await inputAnalysis(page,old.url);await page.getByRole('button',{name:'この案件で分析する'}).click();
 await expect(page.getByLabel('表示する分析')).toHaveValue(id,{timeout:2000});
 await expect(page.getByRole('status')).toHaveText('準備中');
 await expect(page.getByRole('button',{name:'受付済み・履歴を確認中'})).toBeDisabled();
 await expect(page.getByText('開始の受付は完了しています。最新の履歴を確認中です。開始ボタンをもう一度押す必要はありません。')).toBeVisible();
 await page.getByRole('button',{name:'状態を更新'}).click();await expect(page.getByLabel('表示する分析')).toHaveValue(id);
 expect(starts).toBe(1);
 visible=true;await page.getByRole('button',{name:'状態を更新'}).click();await expect(page.getByRole('status')).toHaveText('準備中');
});
test('a stalled start times out visibly without retrying the POST or presenting an unconfirmed queued result',async({page})=>{
 await page.clock.install();let starts=0,release=()=>{};
 const gate=new Promise<void>(resolve=>{release=resolve;});
 const old=customerViewFixture('2026-11-27T10:00:00Z');
 await page.route('**/api/live-analyses**',async route=>{
  if(route.request().url().endsWith('/quote'))return route.fulfill({json:{url:old.url,scopeMode:'available_likes',estimatedYen:227,ceilingYen:3000,canStart:true}});
  if(route.request().method()==='POST'){starts++;await gate;return route.abort().catch(()=>{});}
  return route.fulfill({json:[old]});
 });
 await page.goto('/analyze');await expect(page.getByRole('status')).toHaveText('分析完了');
 await inputAnalysis(page,old.url);await page.getByRole('button',{name:'この案件で分析する'}).click();
 await expect.poll(()=>starts).toBe(1);await page.clock.fastForward(31000);
 await expect(page.locator('main').getByRole('alert')).toContainText('開始の受付を確認できませんでした');
 await expect(page.getByRole('button',{name:'この案件で分析する'})).toBeDisabled();
 await expect(page.getByRole('status')).toHaveText('分析完了');
 await page.getByRole('button',{name:'状態を更新'}).click();expect(starts).toBe(1);release();
});
test('an invalid start acknowledgement requires reconciliation and never fabricates a new result',async({page})=>{
 let starts=0;const old=customerViewFixture('2026-11-27T10:00:00Z');
 await page.route('**/api/live-analyses**',route=>{
  if(route.request().url().endsWith('/quote'))return route.fulfill({json:{url:old.url,estimatedYen:227,ceilingYen:3000,canStart:true}});
  if(route.request().method()==='POST'){starts++;return route.fulfill({json:{}});}
  return route.fulfill({json:[old]});
 });
 await page.goto('/analyze');await expect(page.getByRole('status')).toHaveText('分析完了');
 await inputAnalysis(page,old.url);await page.getByRole('button',{name:'この案件で分析する'}).click();
 await expect(page.locator('main').getByRole('alert')).toContainText('開始の受付を確認できませんでした');
 await expect(page.getByLabel('表示する分析')).toHaveValue(old.id);expect(starts).toBe(1);
 await expect(page.getByRole('button',{name:'この案件で分析する'})).toBeDisabled();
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
 await expect(result.getByRole('button',{name:'全員3人'})).toHaveAttribute('aria-pressed','true');
 const travel=result.getByRole('region',{name:'旅行・お出かけ'});
 await expect(travel.getByRole('heading',{name:'旅行・お出かけ'})).toBeVisible();
 await expect(result.getByText('案件別評価は未実施')).toBeVisible();
 await expect(result.getByRole('region',{name:'性別・年代の参考分布'}).locator('table')).toHaveCount(0);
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
 await expect(result.getByLabel('分析対象の範囲')).toContainText('いいねした人の一覧は未取得');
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
for(const width of [1440,375])test(`PR outcome explains the subset and cohort findings at ${width}px without new analysis`,async({page})=>{
 await page.setViewportSize({width,height:1000});let mutations=0;
 const row=prOutcomeFixture();
 await page.route('**/api/live-analyses**',route=>{
  if(route.request().method()!=='GET'){mutations++;return route.abort();}
  return route.fulfill({json:[row]});
 });
 await page.goto('/analyze/history');
 const result=page.getByRole('region',{name:'分析結果'}),scope=result.getByRole('region',{name:'投稿全体の反応と今回の確認対象',includeHidden:true}),outcome=result.getByRole('region',{name:'今回のPRで確認できたこと'});
 await expect(result.getByLabel('分析対象の範囲')).toContainText('投稿のいいね 6,400件 のうち、今回調べたのは 1,000人');await expect(scope).toContainText('6,400件');await expect(scope).toContainText('このうち 1,000人 を今回の分析対象に');await expect(scope).toContainText('重複を除いた分析対象 1,009人');
 await expect(outcome).toContainText('1,009人中 19人');await expect(outcome).toContainText('来場・購買・問い合わせなどの実績は未取得');
 const fit=outcome.getByRole('region',{name:'案件適合スコア'});
 await expect(fit).not.toContainText('/ 100点');await expect(fit).toContainText('採点保留');
 await expect(fit).toContainText('情報の充足度 0.8%');await expect(fit).toContainText('1,009人 × 3条件');
 await expect(fit.getByRole('progressbar')).toHaveAttribute('max','100');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 expect(await outcome.evaluate(node=>node.getBoundingClientRect().top)).toBeLessThan(await result.getByRole('heading',{name:'性別・年代',exact:true}).evaluate(node=>node.getBoundingClientRect().top));
 await expect(page.getByLabel('分析の工程')).toHaveCount(0);
 const other=result.locator('.live-other-interests');await expect(other.getByText('読書',{exact:true})).not.toBeVisible();
 await other.getByText('その他の関心',{exact:false}).first().click();await expect(other.getByText('読書',{exact:true})).toBeVisible();
 await other.getByText('その他の関心',{exact:false}).first().click();
 await page.screenshot({path:`test-results/pr-outcome-${width}-all.png`,fullPage:true});
 await result.getByRole('button',{name:'いいねした人1,000人',exact:true}).click();await expect(outcome).toContainText('1,000人中 18人');await expect(scope).toContainText('6,400件');
 await result.getByRole('button',{name:'コメントした人15人',exact:true}).click();await expect(outcome).toContainText('15人中 2人');
 await expect(fit).toContainText('1人以上を判断できた条件：2 / 3');await expect(fit).toContainText('情報の充足度 6.7%');await expect(fit).toContainText('案件全体の適合は未確定');
 await expect(result.getByRole('region',{name:'性別・年代の参考分布'})).toContainText('参考分布の集計がありません');
 await result.getByRole('button',{name:'全員1,009人',exact:true}).click();
 const unavailable={...row,report:{...row.report!,campaign:{...row.report!.campaign!,matchedPeople:0,unknownPeople:1009,criteria:row.report!.campaign!.criteria.map(c=>({...c,matched:0,notMatched:0,unknown:1009}))}}};
 row.report=unavailable.report;await page.getByRole('button',{name:'状態を更新'}).click();await expect(outcome).toContainText('案件との接点を判断する材料が不足');
 await expect(fit).not.toContainText('/ 100点');await expect(fit).toContainText('採点保留');await expect(fit).toContainText('情報の充足度 0.0%');
 await expect(outcome).toContainText('PRの失敗を意味するものではありません');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:`test-results/pr-outcome-${width}-unknown.png`,fullPage:true});expect(mutations).toBe(0);
});
for(const width of [1440,375])test(`campaign matches and general interests keep an explicit population at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});let mutations=0;
 const row=matchedAudienceFixture();
 await page.route('**/api/live-analyses**',route=>{
  if(route.request().method()!=='GET'){mutations++;return route.abort();}
  return route.fulfill({json:[row]});
 });
 await page.goto('/analyze/history');
 const result=page.getByRole('region',{name:'分析結果'}),outcome=result.getByRole('region',{name:'今回のPRで確認できたこと'}),features=result.getByRole('region',{name:'選択した人の特徴'}),options=result.getByRole('group',{name:'特徴を見る人を選ぶ'});
 await expect(outcome).toContainText('1,009人中 41人');await expect(options.getByRole('button',{name:/反応した人全体/})).toHaveAttribute('aria-pressed','true');
 await expect(features.getByRole('region',{name:'性別・年代の参考分布'})).toContainText('対象1,009人のうち、164人の趣味');
 await options.getByRole('button',{name:/案件に接点あり.*41人/}).click();
 await expect(result.getByRole('heading',{name:'案件に接点がある41人の特徴'})).toBeVisible();
 await result.getByText('人数の数え方を見る',{exact:true}).click();await expect(result.getByLabel('対象人数の計算')).toBeVisible();await expect(result.getByLabel('対象人数の計算')).toContainText('いいね1,000人 ＋ コメント15人 − 重複6人 ＝ 全員1,009人');
 const benchmark=features.getByRole('region',{name:'性別・年代の参考分布'});
 await expect(benchmark).toContainText('対象41人のうち、24人の趣味');
 await expect(features.getByLabel('趣味・関心の確認人数')).toContainText('41人中 24人');await expect(features).not.toContainText('1,009人中 164人');
 await expect(benchmark.getByRole('region',{name:'性別の参考割合'})).toContainText('女性');
 await expect(features).not.toContainText('性別 × 年代');
 await page.screenshot({path:`test-results/matched-features-${width}.png`,fullPage:true});
 await options.getByRole('button',{name:/反応した人全体.*1,009人/}).click();
 await expect(benchmark).toContainText('対象1,009人のうち、164人の趣味');
 await expect(result.getByRole('heading',{name:'参考：反応した人全体の特徴'})).toBeVisible();await expect(features.getByLabel('趣味・関心の確認人数')).toContainText('1,009人中 164人');
 await expect(features).toContainText('趣味・関心が分かった人数は、案件に合う人数を示すものではありません');await expect(outcome).toContainText('1,009人中 41人');
 await page.screenshot({path:`test-results/general-features-${width}.png`,fullPage:true});
 await result.getByRole('button',{name:'コメントした人15人',exact:true}).click();await expect(outcome).toContainText('15人中 6人');await expect(features.getByLabel('趣味・関心の確認人数')).toContainText('15人中 6人');
 await options.getByRole('button',{name:/案件に接点あり.*6人/}).click();await expect(features.getByLabel('趣味・関心の確認人数')).toContainText('6人中 6人');
 await result.getByRole('button',{name:'全員1,009人',exact:true}).click();await expect(features.getByLabel('趣味・関心の確認人数')).toContainText('41人中 24人');
 row.report={...row.report!,campaign:{...row.report!.campaign!,matchedPeople:0},matchedAudience:undefined};
 await page.getByRole('button',{name:'状態を更新'}).click();await expect(options).toHaveCount(0);await expect(features.getByLabel('趣味・関心の確認人数')).toContainText('1,009人中 164人');
 await expect(result.getByRole('heading',{name:'参考：反応した人全体の特徴'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(mutations).toBe(0);
});
for(const width of [1440,375])test(`marketing report shows evidence, actions, public private-account bios and printable scope at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});let mutations=0;
 const row=matchedAudienceFixture();row.report!.textCoverage={version:1,total:1009,unavailable:59,private:400,privateWithText:250,publicWithText:450,publicWithoutText:100,withPosts:200,withComments:10,budgetLimited:40,audited:550};row.report!.profileCoverage={requested:1009,received:950,unavailable:59};
 await page.route('**/api/live-analyses**',route=>{if(route.request().method()!=='GET'){mutations++;return route.abort();}return route.fulfill({json:[row]});});
 await page.goto('/analyze/history');const result=page.getByRole('region',{name:'分析結果'});
 await expect(result.getByRole('heading',{name:'PRマーケティングレポート',exact:true})).toBeVisible();
 await expect(result.getByRole('region',{name:'次の施策のヒント'})).toContainText('子育てとの接点');
 await expect(result.getByRole('navigation',{name:'レポートの項目'}).getByRole('link')).toHaveCount(3);
 await expect(result.getByRole('region',{name:'案件適合スコア'})).toContainText('総合評価に必要な情報が不足');
 await expect(result.getByRole('region',{name:'案件適合スコア'})).not.toContainText('案件との適合度が低い');
 const info=result.getByRole('region',{name:'調査範囲と不明の内訳'});
 await expect(info.getByLabel('全体の取得率と本文利用率')).toContainText('全体のプロフィール取得率94.2%');
 await expect(info.getByLabel('全体の取得率と本文利用率')).toContainText('プロフィールの公開本文を利用69.4%');
 await expect(info.locator('.report-input-breakdown')).toContainText('鍵アカウント・公開自己紹介等あり250人');
 await expect(info.locator('.report-input-breakdown')).toContainText('鍵アカウント・公開本文なし150人');
 await result.getByRole('button',{name:'コメントした人15人',exact:true}).click();await expect(result.locator('.report-metadata')).toContainText('コメントした人 15人');
 await expect(info).toContainText('今回調べた1,009人全体');
 await result.getByRole('button',{name:'全員1,009人',exact:true}).click();
 await page.evaluate(()=>{(window as any).fixturePrintCalls=0;window.print=()=>{(window as any).fixturePrintCalls++;};});
 await result.getByRole('button',{name:'印刷・PDF保存'}).click();expect(await page.evaluate(()=>(window as any).fixturePrintCalls)).toBe(1);
 const details=result.locator('details'),closedBefore=await details.evaluateAll(nodes=>nodes.filter(node=>!(node as HTMLDetailsElement).open).length);
 expect(closedBefore).toBeGreaterThan(0);await page.evaluate(()=>dispatchEvent(new Event('beforeprint')));
 await expect(result.getByLabel('対象人数の計算')).toBeVisible();expect(await details.evaluateAll(nodes=>nodes.every(node=>(node as HTMLDetailsElement).open))).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:`test-results/marketing-report-${width}.png`,fullPage:true});
 await page.emulateMedia({media:'print'});await expect(page.locator('.analysis-sidebar')).toBeHidden();await expect(result.getByRole('button',{name:'印刷・PDF保存',includeHidden:true})).toBeHidden();
 await expect(result.locator('.report-metadata')).toContainText('全員（重複を除く） 1,009人');
 await page.pdf({path:`test-results/marketing-report-${width}.pdf`,format:'A4',printBackground:true});
 await page.evaluate(()=>dispatchEvent(new Event('afterprint')));expect(await details.evaluateAll(nodes=>nodes.filter(node=>!(node as HTMLDetailsElement).open).length)).toBe(closedBefore);
 expect(mutations).toBe(0);
});
