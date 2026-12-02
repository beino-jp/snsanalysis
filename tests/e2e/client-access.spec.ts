import {test,expect} from '@playwright/test';
import {createHash,createHmac,randomUUID} from 'node:crypto';
import pg from 'pg';
import {stoppedBoundaryFixture} from '../fixtures/analysis-boundary';
import {stoppedAiFixture} from '../fixtures/ai-continuation';
import {stoppedRetryFixture} from '../fixtures/profile-retry';
import {stoppedReadbackFixture} from '../fixtures/profile-readback';
import {stoppedAudienceFixture} from '../fixtures/continuation';
import {ICE_CAMPAIGN_BRIEF} from '../../src/domain/live-campaign';
import {stoppedLikersFixture} from '../fixtures/likes-recovery';
import {stoppedQuotaFixture} from '../fixtures/profile-quota';
test.skip(process.env.E2E_LIVE_FIXTURES!=='true','Local fixture Worker and fake credentials required.');
test.use({launchOptions:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:undefined});
const owner='client-fixture@example.test',peer='peer-fixture@example.test';
const ids=[randomUUID(),randomUUID(),randomUUID()],period=`client-fixture-${randomUUID()}`;
const connectionString=process.env.E2E_DATABASE_URL??'postgresql://reach:reach_local_only@127.0.0.1:5432/reach';
function database(){
 if(!['127.0.0.1','localhost'].includes(new URL(connectionString).hostname))throw Error('Local fixture database required');
 return new pg.Client({connectionString});
}
const sessionKey=(email:string)=>'auth-session:'+createHash('sha256').update(email).digest('hex');
function cookie(email:string,exp=Date.now()+600000){
 const body=Buffer.from(JSON.stringify({email,version:'fixture-only',exp})).toString('base64url');
 return body+'.'+createHmac('sha256','local-smoke-only-32-character-signature-key').update(body).digest('hex');
}
test.beforeAll(async({baseURL})=>{
 if(!baseURL||!['127.0.0.1','localhost'].includes(new URL(baseURL).hostname))throw Error('Local fixture server required');
 const db=database();await db.connect();
 const unknown={value:'不明',confidence:0,reason:'不足',evidence:[]};
 const report={displayedLikes:100,displayedComments:50,commentRecords:1,uniqueCommenters:1,audience:{people:[{username:'fixture_private_identifier',status:'analyzed',description:'PRIVATE_FIXTURE_TEXT',gender:unknown,age:unknown,interests:[{value:'cooking',confidence:0.8,reason:'PRIVATE_FIXTURE_REASON',evidence:['PRIVATE_FIXTURE_QUOTE']}]}]}};
 try{
  await db.query('INSERT INTO live_budget_months(period) VALUES($1)',[period]);
  for(const [i,email]of [owner,peer].entries()){
   await db.query('INSERT INTO settings(id,payload) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload',[sessionKey(email),JSON.stringify({version:'fixture-only'})]);
   await db.query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,actual_yen,cost_usd,report) VALUES($1,$2,$3,$4,$5,300,'completed',11,0.0352,$6)",[ids[i],email,randomUUID(),`https://www.instagram.com/p/CLIENT_FIXTURE_${i}/`,period,JSON.stringify(report)]);
  }
  await db.query('INSERT INTO settings(id,payload) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload',[sessionKey('admin-fixture@example.test'),JSON.stringify({version:'fixture-only'})]);
  const checkpoint={status:'completed',names:Array.from({length:500},(_,i)=>`PRIVATE_FIXTURE_${i}`),profileInputs:[{username:'PRIVATE_FIXTURE_PROFILE',biography:'PRIVATE_FIXTURE_TEXT'}],runs:[],profileJournal:{runs:[{key:'profiles',runId:'PRIVATE_FIXTURE_RUN',status:'RUNNING',cleanup:'deleted',capUsd:1.3,costUsd:1.1}]},audience:{people:[]}};
  await db.query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,checkpoint) VALUES($1,$2,$3,$4,$5,3000,'manual_check_required',$6)",[ids[2],'admin-fixture@example.test',randomUUID(),'https://www.instagram.com/p/ADMIN_FIXTURE_ONLY/',period,JSON.stringify(checkpoint)]);
 }finally{await db.end();}
});
test.afterAll(async()=>{
 const db=database();await db.connect();
 try{
  await db.query('DELETE FROM live_analyses WHERE id=ANY($1::text[])',[ids]);
  await db.query('DELETE FROM live_budget_months WHERE period=$1',[period]);
  await db.query('DELETE FROM settings WHERE id=ANY($1::text[])',[[sessionKey(owner),sessionKey(peer),sessionKey('admin-fixture@example.test')]]);
 }finally{await db.end();}
});
test('client sees only owned aggregates and cannot open admin data or recovery',async({page,context,baseURL})=>{
 await context.addCookies([{name:'reach-session',value:cookie(owner),url:baseURL!,httpOnly:true,sameSite:'Strict'}]);
 await page.goto('/');await expect(page).toHaveURL(/\/analyze$/);
 await expect(page.getByText('ダッシュボードに戻る')).toHaveCount(0);
 await expect(page.getByRole('region',{name:'分析結果'}).getByRole('heading',{name:'食・料理',exact:true})).toBeVisible();
 const response=await context.request.get('/api/live-analyses');expect(response.ok()).toBe(true);
 const rows=await response.json();expect(rows).toHaveLength(1);expect(rows[0].id).toBe(ids[0]);
 expect(JSON.stringify(rows)).not.toMatch(/PRIVATE_FIXTURE|fixture_private_identifier|CLIENT_FIXTURE_1/);
 expect(JSON.stringify(rows)).not.toMatch(/"[^"\n]*(?:cost|yen|budget|ceiling|price)[^"\n]*":/i);
 expect(await page.locator('main').innerText()).not.toMatch(/円|USD|費用|予算|料金/);
 const spoofed=await context.request.get(`/api/live-analyses?owner_email=${peer}&id=${ids[1]}`);
 expect((await spoofed.json()).map((row:{id:string})=>row.id)).toEqual([ids[0]]);
 for(const path of ['/api/validation-reports','/api/jobs','/api/campaigns'])expect((await context.request.get(path)).ok()).toBe(false);
 for(const endpoint of ['recover','continue','quota-resume','likes-resume']){const recovery=await context.request.post(`/api/live-analyses/${ids[1]}/${endpoint}`,{headers:{origin:'https://test.example.test'},data:endpoint==='quota-resume'?{action:'preview'}:{review:'0'.repeat(64)}});expect(recovery.ok()).toBe(false);}
 await expect(page.getByRole('link',{name:'録画用デモ'})).toHaveCount(0);
 for(const path of ['/analyze/demo','/admin/mock']){await page.goto(path);await expect(page).toHaveURL(/\/analyze$/);}
 await page.goto('/admin/live-status');await expect(page).toHaveURL(/\/login$/);
});
test('expired sessions and foreign origins are rejected before creating an analysis',async({context,baseURL})=>{
 await context.addCookies([{name:'reach-session',value:cookie(owner,Date.now()-1000),url:baseURL!,httpOnly:true,sameSite:'Strict'}]);
 expect((await context.request.get('/api/live-analyses')).status()).toBe(401);
 await context.addCookies([{name:'reach-session',value:cookie(owner),url:baseURL!,httpOnly:true,sameSite:'Strict'}]);
 const requestKey=randomUUID();
 const denied=await context.request.post('/api/live-analyses',{headers:{origin:'https://foreign.example.test'},data:{url:'https://www.instagram.com/p/CLIENT_FIXTURE_NEW/',requestKey,confirmed:true}});
 expect(denied.ok()).toBe(false);
 const db=database();await db.connect();
 try{expect((await db.query('SELECT id FROM live_analyses WHERE request_key=$1',[requestKey])).rows).toEqual([]);}finally{await db.end();}
});

test('a client stop shows administrator guidance without financial amounts or internal billing details',async({page,context,baseURL})=>{
 const id=randomUUID(),db=database();await db.connect();
 try{
  await db.query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,actual_yen,cost_usd,error,created_at) VALUES($1,$2,$3,$4,$5,300,'budget_stopped',301,1.003,$6,$7)",[id,owner,randomUUID(),'https://www.instagram.com/p/STOP_FIXTURE_ONLY/',period,'PRIVATE_BILLING 300円 USD 費用確認',new Date(Date.now()+1000)]);
  await context.addCookies([{name:'reach-session',value:cookie(owner),url:baseURL!,httpOnly:true,sameSite:'Strict'}]);
  await page.goto('/analyze/history');await expect(page.getByRole('status')).toHaveText('管理者の確認が必要');await expect(page.locator('main').getByRole('alert')).toContainText('管理者へお問い合わせください');
  expect(await page.locator('main').innerText()).not.toMatch(/円|USD|費用|予算|料金|PRIVATE_BILLING/);
  const rows=await(await context.request.get('/api/live-analyses')).json();expect(JSON.stringify(rows)).not.toMatch(/"[^"\n]*(?:cost|yen|budget|ceiling|price)[^"\n]*":|PRIVATE_BILLING/i);
  const stored=(await db.query('SELECT actual_yen,cost_usd,error FROM live_analyses WHERE id=$1',[id])).rows[0];expect(stored.actual_yen).toBe(301);expect(Number(stored.cost_usd)).toBe(1.003);expect(stored.error).toBe('PRIVATE_BILLING 300円 USD 費用確認');
 }finally{await db.query('DELETE FROM live_analyses WHERE id=$1',[id]);await db.end();}
});

test('expanded quote checks the migrated database and budget without creating a reservation or starting a provider',async({context,baseURL})=>{
 await context.addCookies([{name:'reach-session',value:cookie(owner),url:baseURL!,httpOnly:true,sameSite:'Strict'}]);
 const db=database();await db.connect();
 try{
  const before=(await db.query('SELECT period,spent_yen,reserved_yen FROM live_budget_months ORDER BY period')).rows;
  const response=await context.request.post('/api/live-analyses/quote',{headers:{origin:'https://test.example.test'},data:{url:'https://www.instagram.com/p/CLIENT_FIXTURE_QUOTE/',campaignBrief:ICE_CAMPAIGN_BRIEF}});
  expect(response.ok()).toBe(true);const quote=await response.json();
  expect(quote).toMatchObject({scopeMode:'available_likes',canStart:true});expect(JSON.stringify(quote)).not.toMatch(/"[^"\n]*(?:cost|yen|budget|ceiling|price)[^"\n]*":/i);
  expect((await db.query('SELECT period,spent_yen,reserved_yen FROM live_budget_months ORDER BY period')).rows).toEqual(before);
  expect((await db.query('SELECT id FROM live_analyses WHERE url=$1',['https://www.instagram.com/p/CLIENT_FIXTURE_QUOTE/'])).rows).toEqual([]);
 }finally{await db.end();}
});

test('admin reads existing profile stop metadata without raw identities or changes to the stopped record',async({page,context,baseURL})=>{
 await context.addCookies([{name:'reach-session',value:cookie('admin-fixture@example.test'),url:baseURL!,httpOnly:true,sameSite:'Strict'}]);
 const db=database();await db.connect();
 try{
  const before=(await db.query('SELECT status,checkpoint,actual_yen,cost_usd FROM live_analyses WHERE id=$1',[ids[2]])).rows;
  await page.goto('/admin/live-status');
  await expect(page.getByText('取得済みの分析対象：500人 ／ 保存済みプロフィール：1人')).toBeVisible();
  await expect(page.getByText('保存時の実行状態：RUNNING ／ 処理位置：unknown')).toBeVisible();
  await expect(page.getByText('取得先から読み取った費用：1.1 USD（精算前）')).toBeVisible();
  await expect(page.getByText('外部保存先の削除：確認済み')).toBeVisible();
  await expect(page.getByRole('button',{name:/再開/})).toHaveCount(0);
  expect(await page.content()).not.toContain('PRIVATE_FIXTURE');
  await page.reload();await expect(page.getByRole('heading',{name:'保存済みの取得状況'})).toBeVisible();
  expect((await db.query('SELECT status,checkpoint,actual_yen,cost_usd FROM live_analyses WHERE id=$1',[ids[2]])).rows).toEqual(before);
 }finally{await db.end();}
});

for(const mode of ['initial','readback','retry','ai','remaining'])test(`${mode} continuation preview is read only and sends one guarded POST only after the admin clicks`,async({page,context,baseURL})=>{
 const stopped=mode==='remaining'?stoppedBoundaryFixture():mode==='ai'?stoppedAiFixture():mode==='retry'?stoppedRetryFixture():stoppedReadbackFixture(),fixture:any={...(mode!=='initial'?stopped.row:stoppedAudienceFixture()),id:randomUUID()},db=database();await db.connect();
 if(mode!=='initial')fixture.checkpoint.profileContinuation.workflowId=`live-profile-continuation-${fixture.id}`;
 if(mode==='remaining'){fixture.checkpoint.profileRepair.workflowId=`live-profile-repair-${fixture.id}`;fixture.checkpoint.profileFormatRecovery.workflowId=`live-profile-format-${fixture.id}-26`;fixture.checkpoint.aiContinuation.workflowId=`live-ai-${fixture.id}-144`;fixture.checkpoint.workflowFailure={stage:'workflow',reason:'WORKFLOW_CPU_LIMIT',recordedAt:'2026-11-30T13:00:00.000Z'};}
 if(mode==='ai'){fixture.checkpoint.profileRepair.workflowId=`live-profile-repair-${fixture.id}`;fixture.checkpoint.profileFormatRecovery.workflowId=`live-profile-format-${fixture.id}-26`;}
 if(mode==='retry')fixture.checkpoint.profileRepair.workflowId=`live-profile-repair-${fixture.id}`;
 const previous=(await db.query('SELECT * FROM live_budget_months WHERE period=$1',[fixture.period])).rows[0];
 try{
  await db.query('INSERT INTO live_budget_months(period,spent_yen,reserved_yen) VALUES($1,20,3000) ON CONFLICT(period) DO UPDATE SET spent_yen=20,reserved_yen=3000',[fixture.period]);
  await db.query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,checkpoint) VALUES($1,$2,$3,$4,$5,3000,'manual_check_required',$6)",[fixture.id,'admin-fixture@example.test',randomUUID(),fixture.url,fixture.period,JSON.stringify(fixture.checkpoint)]);
  for(const {key,state}of mode!=='initial'?stopped.operations:[{key:'acquire',state:'completed'},{key:'profiles',state:'started'}])await db.query('INSERT INTO live_operations(analysis_id,key,state) VALUES($1,$2,$3)',[fixture.id,key,state]);
  await context.addCookies([{name:'reach-session',value:cookie('admin-fixture@example.test'),url:baseURL!,httpOnly:true,sameSite:'Strict'}]);
  const before=(await db.query('SELECT status,checkpoint FROM live_analyses WHERE id=$1',[fixture.id])).rows;
  const posted:any[]=[];
  await page.route(`**/api/live-analyses/${fixture.id}/continue`,async route=>{posted.push(route.request().postDataJSON());await route.fulfill({json:{id:fixture.id}});});
  await page.goto('/admin/live-status');await expect(page.getByRole('heading',{name:'取得済みの対象から続きを処理する'})).toBeVisible();
  await expect(page.getByText(/保存済みの1,009人が対象です/)).toBeVisible();await expect(page.getByText((mode==='ai'||mode==='remaining')?/見積もり上限：[1-2],/:/見積もり上限：2,/)).toBeVisible();
  if(mode==='remaining'){await expect(page.getByText(/判定済み523人分を保持し、残り486人だけを続けます/)).toBeVisible();await expect(page.getByText('停止した段階：workflow ／ 理由コード：WORKFLOW_CPU_LIMIT')).toBeVisible();}
  if(mode==='ai'){await expect(page.getByText(/保存済み959人分と判定済み144人の結果を保持/)).toBeVisible();await expect(page.getByText(/AI応答の終了状態：以前の記録のため不明/)).toBeVisible();}
  if(mode==='retry')await expect(page.getByText(/保存済みのプロフィール495人分を保持します/)).toBeVisible();
  if(mode==='readback')await expect(page.getByText(/保存済みのプロフィール38人分を保持/)).toBeVisible();
  await page.locator('.live-page > .panel').last().screenshot({path:`test-results/${mode}-continuation-review-1440.png`});
  expect(posted).toHaveLength(0);await page.reload();expect(posted).toHaveLength(0);
  const foreign=await context.request.post(`/api/live-analyses/${fixture.id}/continue`,{headers:{origin:'https://foreign.example.test'},data:{review:'a'.repeat(64)}});expect(foreign.ok()).toBe(false);
  expect((await db.query('SELECT status,checkpoint FROM live_analyses WHERE id=$1',[fixture.id])).rows).toEqual(before);
  await page.getByRole('button',{name:'取得済みの対象から分析を続ける',exact:true}).click();
  await expect(page).toHaveURL(/\/analyze\/history$/);expect(posted).toHaveLength(1);expect(posted[0]).toEqual({review:expect.stringMatching(/^[a-f0-9]{64}$/)});
  expect((await db.query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[fixture.period])).rows[0]).toEqual({spent_yen:20,reserved_yen:3000});
 }finally{
  await db.query('DELETE FROM live_analyses WHERE id=$1',[fixture.id]);
  if(previous)await db.query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[fixture.period,previous.spent_yen,previous.reserved_yen]);else await db.query('DELETE FROM live_budget_months WHERE period=$1',[fixture.period]);await db.end();
 }
});

test('verified results remain visible to the owner while an unknown earlier fee keeps its reservation',async({page,context,baseURL})=>{
 const id=randomUUID(),db=database();await db.connect();
 const report={source:'server-analysis',analysisFinished:true,billingPending:true,unconfirmedCostCeilingUsd:1.3,knownCostUsd:0.05,aiQuality:{retried:1,incomplete:1,refused:0},displayedLikes:100,displayedComments:20,commentRecords:1,uniqueCommenters:1,audience:{people:[{username:'PRIVATE_PENDING_PERSON',status:'insufficient',gender:{value:'不明',confidence:0,reason:'',evidence:[]},age:{value:'不明',confidence:0,reason:'',evidence:[]},interests:[],description:''}]}};
 try{
  await db.query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,report,error,completed_at) VALUES($1,$2,$3,$4,$5,3000,'manual_check_required',$6,'費用の確認中',now())",[id,'admin-fixture@example.test',randomUUID(),'https://www.instagram.com/p/PENDING_FIXTURE_ONLY/',period,JSON.stringify(report)]);
  await context.addCookies([{name:'reach-session',value:cookie('admin-fixture@example.test'),url:baseURL!,httpOnly:true,sameSite:'Strict'}]);
  const before=(await db.query('SELECT status,actual_yen,cost_usd,report FROM live_analyses WHERE id=$1',[id])).rows;
  await page.goto('/analyze/history');await expect(page.getByRole('region',{name:'分析結果'})).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('分析完了');await expect(page.getByRole('heading',{name:'性別・年代',exact:true})).toBeVisible();
  await expect(page.getByText(/AIの有効な応答を確認できなかった1人/)).not.toBeVisible();await page.getByText('調査範囲・情報の充足度を確認する',{exact:true}).click();await expect(page.getByText(/AIの有効な応答を確認できなかった1人/)).toBeVisible();
  const response=await context.request.get('/api/live-analyses');const row=(await response.json()).find((row:any)=>row.id===id);expect(row.status).toBe('completed');expect(row).not.toHaveProperty('actualYen');expect(JSON.stringify(row)).not.toMatch(/PRIVATE_PENDING_PERSON|unconfirmedCostCeiling|knownCostUsd/);
  await page.reload();await expect(page.getByRole('region',{name:'分析結果'})).toBeVisible();
  expect((await db.query('SELECT status,actual_yen,cost_usd,report FROM live_analyses WHERE id=$1',[id])).rows).toEqual(before);
 }finally{await db.query('DELETE FROM live_analyses WHERE id=$1',[id]);await db.end();}
});

test('admin can read the failed AI HTTP category and restart registration without exposing bodies or changing the stopped analysis',async({page,context,baseURL})=>{
 const {row,operations}=stoppedAiFixture(),id=randomUUID(),db=database();await db.connect();
 row.checkpoint.failure={stage:'144',reason:'PROVIDER_HTTP_400',recordedAt:'2026-11-30T13:00:00.000Z',provider:{service:'openai',category:'BadRequestError',status:400,code:'invalid_json_schema',param:'response_format',requestId:'req_fixture',body:'PRIVATE_ERROR_BODY',headers:{authorization:'PRIVATE_ERROR_KEY'}}};row.checkpoint.aiContinuation={index:144,dispatch:'confirmed',workflowId:'PRIVATE_WORKFLOW'};
 try{
  await db.query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,checkpoint) VALUES($1,$2,$3,$4,$5,3000,'manual_check_required',$6)",[id,'admin-fixture@example.test',randomUUID(),row.url,period,JSON.stringify(row.checkpoint)]);
  for(const op of operations)await db.query('INSERT INTO live_operations(analysis_id,key,state) VALUES($1,$2,$3)',[id,op.key,op.state]);
  await context.addCookies([{name:'reach-session',value:cookie('admin-fixture@example.test'),url:baseURL!,httpOnly:true,sameSite:'Strict'}]);
  const before=(await db.query('SELECT status,checkpoint FROM live_analyses WHERE id=$1',[id])).rows;
  await page.goto('/admin/live-status');await expect(page.getByText(/AI接続の診断：BadRequestError ／ HTTP：400 ／ コード：invalid_json_schema ／ 項目：response_format/)).toBeVisible();await expect(page.getByText('AI続行の登録：confirmed ／ 開始位置：145人目')).toBeVisible();await expect(page.getByText(/停止記録の日時：/)).toBeVisible();
  expect(await page.content()).not.toMatch(/PRIVATE_ERROR|PRIVATE_WORKFLOW/);await expect(page.getByRole('button',{name:'取得済みの対象から分析を続ける',exact:true})).toHaveCount(0);
  await page.reload();expect((await db.query('SELECT status,checkpoint FROM live_analyses WHERE id=$1',[id])).rows).toEqual(before);
 }finally{await db.query('DELETE FROM live_analyses WHERE id=$1',[id]);await db.end();}
});

for(const [width,blocked]of [[1440,false],[375,false],[1440,true]] as const)test(`Apify quota recovery preview is read-only at ${width}px (blocked ${blocked})`,async({page,context,baseURL})=>{
 await page.setViewportSize({width,height:900});await context.addCookies([{name:'reach-session',value:cookie('admin-fixture@example.test'),url:baseURL!,httpOnly:true,sameSite:'Strict'}]);
 const {row}=stoppedQuotaFixture(),quotaId=randomUUID(),db=database();await db.connect();let previous:any,starts=0,previews=0,releaseStart=()=>{};
 const startGate=new Promise<void>(resolve=>{releaseStart=resolve;});
 try{
  previous=(await db.query('SELECT * FROM live_budget_months WHERE period=$1',[row.period])).rows[0];
  await db.query('INSERT INTO live_budget_months(period,spent_yen,reserved_yen) VALUES($1,0,3000) ON CONFLICT(period) DO UPDATE SET spent_yen=0,reserved_yen=3000',[row.period]);
  await db.query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,checkpoint,created_at) VALUES($1,$2,$3,$4,$5,3000,'manual_check_required',$6,$7)",[quotaId,'admin-fixture@example.test',randomUUID(),row.url,row.period,JSON.stringify(row.checkpoint),new Date(Date.now()+1000)]);
  for(const op of stoppedQuotaFixture().operations)await db.query('INSERT INTO live_operations(analysis_id,key,state) VALUES($1,$2,$3)',[quotaId,op.key,op.state]);
  await page.route(`**/api/live-analyses/${quotaId}/quota-resume`,async route=>{
   const input=route.request().postDataJSON();
   if(input.action==='preview'){previews++;return blocked?route.fulfill({status:409,json:{error:'Apifyの利用枠の読み取りを拒否されました。確認コード：LIMITS:HTTP_403',diagnostic:'LIMITS:HTTP_403'}}):route.fulfill({json:{review:'a'.repeat(64),people:408,savedProfiles:19,retryPeople:20,remainingProfiles:388,estimatedYen:1051,unconfirmedCostCeilingUsd:0.052}});}
   expect(input).toEqual({action:'start',review:'a'.repeat(64)});starts++;await startGate;return route.fulfill({json:{id:quotaId}});
  });
  await page.goto('/admin/live-status');const section=page.getByRole('region',{name:'Apify利用枠変更後の再開'});await expect(section).toBeVisible();expect(previews).toBe(0);expect(starts).toBe(0);
  await section.getByRole('button',{name:'Apifyの利用枠と実行履歴を確認'}).click();expect(starts).toBe(0);
  expect((await db.query('SELECT checkpoint FROM live_analyses WHERE id=$1',[quotaId])).rows[0].checkpoint).toEqual(row.checkpoint);
  if(blocked){await expect(section.getByRole('alert')).toContainText('LIMITS:HTTP_403');await expect(section.getByText(/追加取得・AI分析は開始していません/)).toBeVisible();await expect(section.getByRole('button',{name:'保存済みデータを使って分析を再開'})).toHaveCount(0);expect(starts).toBe(0);return;}
  await expect(section.getByText(/残り388人のプロフィール確認/)).toBeVisible();expect(previews).toBe(1);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:`test-results/quota-resume-${width}.png`,fullPage:true});
  const start=section.getByRole('button',{name:'保存済みデータを使って分析を再開'});await start.click();await expect.poll(()=>starts).toBe(1);await expect(section.getByRole('button',{name:'再開を受け付けています…'})).toBeDisabled();releaseStart();await expect(page).toHaveURL(/\/analyze\/history$/);expect(starts).toBe(1);
 }finally{
  releaseStart();await db.query('DELETE FROM live_analyses WHERE id=$1',[quotaId]);if(previous)await db.query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[row.period,previous.spent_yen,previous.reserved_yen]);else await db.query('DELETE FROM live_budget_months WHERE period=$1',[row.period]);await db.end();
 }
});

for(const [width,blocked]of [[1440,false],[375,false],[375,true]] as const)test(`deleted liker recovery is explicit and read-only before a click at ${width}px (blocked ${blocked})`,async({page,context,baseURL})=>{
 const source=stoppedLikersFixture(),id=randomUUID(),db=database();await db.connect();
 const beforeLedger=(await db.query('SELECT * FROM live_budget_months WHERE period=$1',[source.row.period])).rows[0];
 try{
  await db.query('INSERT INTO live_budget_months(period,spent_yen,reserved_yen) VALUES($1,20,3000) ON CONFLICT(period) DO UPDATE SET spent_yen=20,reserved_yen=3000',[source.row.period]);
  await db.query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,checkpoint,created_at) VALUES($1,$2,$3,$4,$5,3000,'manual_check_required',$6,$7)",[id,'admin-fixture@example.test',randomUUID(),source.row.url,source.row.period,JSON.stringify(source.row.checkpoint),new Date(Date.now()+1000)]);
  await db.query("INSERT INTO live_operations(analysis_id,key,state) VALUES($1,'acquire','started')",[id]);
  const before=(await db.query('SELECT status,checkpoint FROM live_analyses WHERE id=$1',[id])).rows[0];
  await context.addCookies([{name:'reach-session',value:cookie('admin-fixture@example.test'),url:baseURL!,httpOnly:true,sameSite:'Strict'}]);
  await page.setViewportSize({width,height:1000});let starts=0;
  await page.route(`**/api/live-analyses/${id}/likes-resume`,async route=>{starts++;expect(route.request().postDataJSON()).toEqual({review:expect.stringMatching(/^[a-f0-9]{64}$/)});return route.fulfill({status:blocked?409:200,json:blocked?{error:'元の実行を確認できませんでした。',diagnostic:'PROVIDER_HTTP_403'}:{id}});});
  await page.goto('/admin/live-status');const panel=page.getByRole('region',{name:'いいね取得の復旧'});
  await expect(panel).toContainText('コメント10人');await expect(panel).toContainText('いいねの再取得費用が発生');await expect(panel).toContainText('1.32 USD');await expect(panel).toContainText('2,962円');
  expect(starts).toBe(0);expect((await db.query('SELECT status,checkpoint FROM live_analyses WHERE id=$1',[id])).rows[0]).toEqual(before);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:`test-results/likes-recovery-${width}-${blocked}.png`,fullPage:true});
  await panel.getByRole('button',{name:'投稿・コメントを保持して、いいねだけ再取得し続ける'}).click();
  if(blocked){await expect(panel.getByRole('alert')).toContainText('確認コード：PROVIDER_HTTP_403');await expect(panel.getByRole('button')).toBeDisabled();}else await expect(page).toHaveURL(/\/analyze\/history$/);
  expect(starts).toBe(1);expect((await db.query('SELECT status,checkpoint FROM live_analyses WHERE id=$1',[id])).rows[0]).toEqual(before);
 }finally{
  await db.query('DELETE FROM live_analyses WHERE id=$1',[id]);
  if(beforeLedger)await db.query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[source.row.period,beforeLedger.spent_yen,beforeLedger.reserved_yen]);else await db.query('DELETE FROM live_budget_months WHERE period=$1',[source.row.period]);await db.end();
 }
});

test('admin compares retained evidence without provider calls, result changes or leaking sources',async({page,context,baseURL})=>{
 const id=randomUUID(),db=database();await db.connect();let writes=0;
 const unknown={value:'不明',confidence:0,reason:'',evidence:[]},reference='2026-11-30T00:00:00.000Z';
 const report={source:'server-analysis',displayedLikes:1,displayedComments:1,uniqueCommenters:1,commentRecords:1,audience:{people:[{username:'PRIVATE_REPLAY_PERSON',status:'private',gender:unknown,age:unknown,interests:[],description:''}]},qualityReplay:{version:1,reference,people:[{username:'PRIVATE_REPLAY_PERSON',private:true,sources:[{field:'biography',text:'女性 / 30代後半',publishedAt:null}]}]}};
 try{
  await db.query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,report,created_at) VALUES($1,$2,$3,$4,$5,3000,'completed',$6,$7)",[id,'admin-fixture@example.test',randomUUID(),'https://www.instagram.com/p/REPLAY_FIXTURE_ONLY/',period,JSON.stringify(report),new Date(Date.now()+5000)]);
  await context.addCookies([{name:'reach-session',value:cookie('admin-fixture@example.test'),url:baseURL!,httpOnly:true,sameSite:'Strict'}]);
  await page.route('**/api/live-analyses**',route=>{if(route.request().method()!=='GET'){writes++;return route.abort();}return route.continue();});
  for(const width of [1440,375]){
   await page.setViewportSize({width,height:1000});await page.goto('/admin/live-status');
   const panel=page.getByRole('region',{name:'保存データでの判定検証'});await expect(panel).toContainText('保存結果 0人 → 現在の判定 1人');await expect(panel).toContainText('正答率を示す検証ではありません');
   await expect(page.locator('body')).not.toContainText('PRIVATE_REPLAY_PERSON');await expect(page.locator('body')).not.toContainText('私は30代女性です');
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  const response=await context.request.get('/api/live-analyses');expect(JSON.stringify(await response.json())).not.toMatch(/PRIVATE_REPLAY_PERSON|私は30代女性|qualityReplay|sources/);
  await page.goto('/analyze/history');
  const demographics=page.getByRole('region',{name:'性別・年代の参考分布'});
  await expect(demographics).toContainText('全国調査の活動に対応する趣味が見つからず');
  await expect(demographics).not.toContainText('30代');
  await expect(page.locator('body')).not.toContainText('PRIVATE_REPLAY_PERSON');
  expect((await db.query('SELECT report FROM live_analyses WHERE id=$1',[id])).rows[0].report).toEqual(report);expect(writes).toBe(0);
 }finally{await db.query('DELETE FROM live_analyses WHERE id=$1',[id]);await db.end();}
});
