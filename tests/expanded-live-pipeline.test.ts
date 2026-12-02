import {afterAll,afterEach,describe,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {query,db} from '../src/server/db';
const external=vi.hoisted(()=>({probe:vi.fn(),ai:vi.fn(),client:null as any,retry:false,mixed:false}));
vi.mock('../scripts/lib/instagram-probe.mjs',async original=>({...await original<any>(),executeProbe:external.probe}));
vi.mock('../src/server/live/apify-client',()=>({liveApifyClient:()=>external.client}));
vi.mock('openai',()=>({default:class{chat={completions:{create:external.ai}};}}));
import {reserveLive,ownedLive} from '../src/server/live/budget';
import {runLiveStage,stopLive} from '../src/server/live/pipeline';
import {liveView} from '../src/server/live/view';
import {ICE_CAMPAIGN_BRIEF} from '../src/domain/live-campaign';
import {profileRecords} from '../scripts/lib/profile-records.mjs';
import {stoppedRetryFixture} from './fixtures/profile-retry';
import {stoppedReadbackFixture} from './fixtures/profile-readback';
import {stoppedAudienceFixture,stoppedOperations} from './fixtures/continuation';
import {continuationPlan,continueLiveAcquisition} from '../src/server/live/continuation';
function fakeServices(batchSizes:number[],profilesOnly=false){
 external.probe.mockImplementation(async(_client,plan,journal,save,onItems)=>{
   for(const step of plan.steps){if(profilesOnly)expect(step.key).toBe('profiles');let items:any[],summary:any,costUsd:number;
    if(step.key==='post'){items=[{ownerUsername:'fixture_owner',ownerId:'1'}];summary={postRecords:1,displayedLikes:12000,displayedComments:93};costUsd=0.005;}
    else if(step.key==='comments'){items=Array.from({length:20},(_,i)=>({ownerUsername:`comment_${i}`,ownerId:String(i+10),text:'fixture'}));summary={commentRecords:20,uniqueCommenters:20};costUsd=0.01;}
    else if(step.key==='likes'){expect(step.limit).toBe(1000);expect(step.cap).toBe(1.32);items=Array.from({length:1000},(_,i)=>({username:`like_${i}`,userId:String(i+100)}));summary={likerRecords:1000};costUsd=1.3015;}
    else{batchSizes.push(step.input.usernames.length);expect(step.input.usernames.length).toBeLessThanOrEqual(20);costUsd=step.input.usernames.length*0.0026;expect(step.cap).toBeGreaterThanOrEqual(costUsd-1e-9);summary={};items=step.input.usernames.map((username:string)=>({username,private:username!=='comment_0',biography:username==='comment_0'?'女性。25歳。アイススケートが好きです。':'',latestPosts:username==='comment_0'?[]:[{caption:'PRIVATE_TEXT_MUST_NOT_BE_RETAINED'}]}));}
    if(step.key==='profiles'&&external.mixed){items[items.length-1]={inputUrl:`https://www.instagram.com/${items[items.length-1].username}/`,error:'not_found',biography:'PRIVATE_TEXT_MUST_NOT_BE_RETAINED'};items[items.length-2]={inputUrl:`https://www.instagram.com/${items[items.length-2].username}/`,error:{type:'not_found'},biography:'PRIVATE_TEXT_MUST_NOT_BE_RETAINED'};items[items.length-3]={username:null};const page=profileRecords(items,step.input.usernames);items=page.items;summary=page.summary;}
    if(step.key==='profiles'&&external.retry&&batchSizes.length===1){items[0]={inputUrl:`https://www.instagram.com/${items[0].username}/`,error:'not_found'};items=profileRecords(items,step.input.usernames).items;}
    await onItems(step.key,items);journal.runs.push({key:step.key,capUsd:step.cap,actor:step.actor,status:'verified',cleanup:'deleted',costUsd,summary});await save();
   }journal.status='completed';await save();
  });
  const unknown={value:'不明',confidence:0,reason:'明示なし',evidence:[]};
  external.ai.mockImplementation(async request=>{
   expect(request.max_completion_tokens).toBe(1600);const payload=JSON.parse(request.messages[1].content);
   expect(payload.username).toMatch(/^comment_\d+$/);
   if(payload.username!=='comment_0')return {usage:{prompt_tokens:50,completion_tokens:50},choices:[{finish_reason:'stop',message:{content:JSON.stringify({person:{gender:{value:'不明',confidence:0,quote:null},age:{value:'不明',confidence:0,quote:null},interests:[]},findings:[]})}}]};expect(JSON.stringify(payload)).not.toContain('PRIVATE_TEXT');
   return {usage:{prompt_tokens:500,completion_tokens:400},choices:[{finish_reason:'stop',message:{content:JSON.stringify({person:{gender:{value:'女性',confidence:0.9,quote:'女性'},age:{value:'20代',confidence:0.9,quote:'25歳'},interests:[{value:'アイススケート',confidence:0.9,quote:'アイススケートが好きです'}]},findings:payload.criteria.map((c:any)=>({criterionId:c.id,status:c.id==='c2'?'unknown':'match',sourceIndex:c.id==='c2'?null:0,quote:c.id==='c2'?null:'アイススケートが好きです'}))})}}]};
  });
}
afterEach(()=>{vi.unstubAllEnvs();external.mixed=false;external.retry=false;});
describe.skipIf(process.env.RUN_DB_TESTS!=='true')('expanded acquisition with isolated fake services',()=>{
 it('finishes 1020 targets with unavailable, missing and differently formatted errors in every batch, without inferring their demographics or stopping other users',async()=>{
  external.mixed=true;
  for(const[k,v]of Object.entries({DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'15000',APIFY_TOKEN:'fixture-only',OPENAI_API_KEY:'fixture-only',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(k,v);
  const owner=`expanded-${randomUUID()}@example.test`,url='https://www.instagram.com/p/FIXTURE_ONLY/',requestKey=randomUUID();
  const period=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
  const previous=(await query('SELECT * FROM live_budget_months WHERE period=$1',[period]))[0];
  const input={url,requestKey,scopeMode:'available_likes' as const,campaignBrief:ICE_CAMPAIGN_BRIEF};
  const {id}=await reserveLive(owner,input);const batchSizes:number[]=[];
  fakeServices(batchSizes);
  try{
   await runLiveStage(id,'acquire');await runLiveStage(id,'acquire');await runLiveStage(id,'profile-setup');for(let batch=0;batch<51;batch++)await runLiveStage(id,`profile-batch-${batch}`);await runLiveStage(id,'profile-finish');
   const checkpoint=(await query('SELECT checkpoint FROM live_analyses WHERE id=$1',[id]))[0].checkpoint;
   expect(checkpoint.names).toHaveLength(1020);expect(batchSizes).toEqual(Array(51).fill(20));expect(JSON.stringify(checkpoint.profileInputs)).not.toContain('PRIVATE_TEXT');
   for(let index=0;index<1020;index++)await runLiveStage(id,index);
   await runLiveStage(id,0);await expect(runLiveStage(id,1020)).rejects.toThrow('INVALID_ANALYSIS_INDEX');
   await runLiveStage(id,'finish');await runLiveStage(id,'finish');
   const row=(await query('SELECT * FROM live_analyses WHERE id=$1',[id]))[0],result=liveView(row).report!;
   expect(row.status).toBe('completed');expect(row.ceiling_yen).toBe(3000);expect(row.actual_yen).toBeLessThan(3000);expect(row.checkpoint).toEqual({});
   expect(result.profileCoverage).toEqual({requested:1020,received:867,unavailable:153});expect(result.privatePeople).toBe(866);expect(result.insufficientPeople).toBe(150);
   expect(result.analyzedPeople).toBe(1020);expect(result.engagement).toMatchObject({likerLimit:1000,identifiedLikers:1000,commentPeople:20,bothPeople:0});
   expect(result.gender).toEqual({女性:1,不明:1019});expect(result.age).toEqual({'20代':1,不明:1019});
   expect(result.campaign?.criteria.map(c=>c.matched)).toEqual([1,0,0]);expect(result.cohorts?.likes.gender).toEqual({不明:1000});
   expect(external.probe).toHaveBeenCalledTimes(52);expect(external.ai).toHaveBeenCalledTimes(20);expect((await reserveLive(owner,input)).created).toBe(false);
   expect(JSON.stringify(result)).not.toMatch(/PRIVATE_TEXT|comment_0|sourceIndex|"evidence"/);
  }finally{
   await query('DELETE FROM live_analyses WHERE id=$1',[id]);
   if(previous)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[period,previous.spent_yen,previous.reserved_yen]);else await query('DELETE FROM live_budget_months WHERE period=$1',[period]);
  }
 },120000);
 it.each(['initial','readback','retry'])('continues 1009 previously acquired identities through %s without reacquisition and retains the uncertain charge reservation',async mode=>{
  for(const[k,v]of Object.entries({DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'15000',APIFY_TOKEN:'fixture-only',OPENAI_API_KEY:'fixture-only',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(k,v);
  external.probe.mockClear();external.ai.mockClear();external.retry=mode==='retry';
  const stopped=mode==='retry'?stoppedRetryFixture():stoppedReadbackFixture(),row:any={...(mode!=='initial'?stopped.row:stoppedAudienceFixture()),id:randomUUID(),owner_email:`continue-pipeline-${randomUUID()}@example.test`},batchSizes:number[]=[],ops=mode!=='initial'?stopped.operations:stoppedOperations;
  if(mode!=='initial')row.checkpoint.profileContinuation.workflowId=`live-profile-continuation-${row.id}`;
  if(mode==='retry')row.checkpoint.profileRepair.workflowId=`live-profile-repair-${row.id}`;
  const read=vi.fn(async()=>({total:19,items:row.checkpoint.names.slice(40,59).map((username:string)=>({username,private:true}))})),deleted=vi.fn(async()=>{});
  external.client={run:(id:string)=>({get:async()=>({id,status:'SUCCEEDED',usageTotalUsd:0.0494,pricingInfo:{pricingModel:'PAY_PER_EVENT'},defaultDatasetId:'fixture-only-dataset'}),delete:deleted}),dataset:()=>({listItems:read,delete:deleted})};
  const previous=(await query('SELECT * FROM live_budget_months WHERE period=$1',[row.period]))[0];
  await query('INSERT INTO live_budget_months(period,spent_yen,reserved_yen) VALUES($1,20,3000) ON CONFLICT(period) DO UPDATE SET spent_yen=20,reserved_yen=3000',[row.period]);
  await query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,checkpoint) VALUES($1,$2,$3,$4,$5,3000,'manual_check_required',$6)",[row.id,row.owner_email,randomUUID(),row.url,row.period,JSON.stringify(row.checkpoint)]);
  for(const op of ops)await query('INSERT INTO live_operations(analysis_id,key,state) VALUES($1,$2,$3)',[row.id,op.key,op.state]);
  fakeServices(batchSizes,true);
  try{
   const plan=continuationPlan(row,ops);
   await continueLiveAcquisition(row.owner_email,row.id,plan.review,{get:async()=>({status:async()=>({status:'errored'})}),create:async()=>({})});
   await runLiveStage(row.id,'acquire');await runLiveStage(row.id,'profile-setup');
   expect(external.probe).not.toHaveBeenCalled();
   for(let batch=0;batch<51;batch++){await runLiveStage(row.id,`profile-batch-${batch}`);await runLiveStage(row.id,`profile-batch-${batch}`);}
   await runLiveStage(row.id,'profile-finish');
   const progress=(await ownedLive(row.owner_email,row.id))[0];expect(progress.profiles_received).toBe(mode==='retry'?983:mode==='readback'?1006:1009);
   expect((await query('SELECT checkpoint FROM live_analyses WHERE id=$1',[row.id]))[0].checkpoint.profilePreflightPeople).toBe(1009);
   for(let index=0;index<1009;index++)await runLiveStage(row.id,index);
   await runLiveStage(row.id,'finish');await runLiveStage(row.id,'finish');await runLiveStage(row.id,'acquire');
   const done=(await query('SELECT * FROM live_analyses WHERE id=$1',[row.id]))[0],view=liveView(done);
   expect(batchSizes).toEqual([...Array(mode==='retry'?24:mode==='readback'?47:50).fill(20),9]);expect(external.probe).toHaveBeenCalledTimes(mode==='retry'?25:mode==='readback'?48:51);
   expect(read).toHaveBeenCalledTimes(mode==='readback'?1:0);expect(deleted).toHaveBeenCalledTimes(mode==='readback'?2:0);
   if(mode==='readback')expect((await query("SELECT state FROM live_operations WHERE analysis_id=$1 AND key='profile-batch-2'",[row.id]))[0].state).toBe('completed');
   expect(external.ai).toHaveBeenCalledTimes(1);
   expect(done.status).toBe('manual_check_required');expect(done.actual_yen).toBeNull();expect(done.cost_usd).toBeNull();expect(done.report.totalCostUsd).toBeUndefined();expect(done.report.knownCostUsd).toBeGreaterThan(0);expect(done.report.unconfirmedCostCeilingUsd).toBe(1.3);
   if(mode==='retry'){expect(view.report?.profileCoverage).toEqual({requested:1009,received:983,unavailable:26});expect(done.checkpoint.discardedProfileRuns).toHaveLength(1);expect(done.report.knownCostUsd).toBeCloseTo(done.checkpoint.profileJournal.runs.reduce((n:number,r:any)=>n+r.costUsd,0)+0.0364+row.checkpoint.runs.reduce((n:number,r:any)=>n+r.costUsd,0)+done.checkpoint.aiCostUsd);}
   expect(view.status).toBe('completed');expect(view.error).toBeNull();expect(view.report?.analyzedPeople).toBe(1009);expect(view.report?.gender).toEqual({不明:1008,女性:1});expect(view.report?.engagement).toMatchObject({identifiedLikers:1000,commentPeople:15,bothPeople:6});
   expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[row.period]))[0]).toEqual({spent_yen:20,reserved_yen:3000});
   expect(JSON.stringify(view)).not.toMatch(/PRIVATE_TEXT|comment_0|fixture-only-prior-run|unconfirmedCost/);
  }finally{
   await query('DELETE FROM live_analyses WHERE id=$1',[row.id]);
   if(previous)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[row.period,previous.spent_yen,previous.reserved_yen]);else await query('DELETE FROM live_budget_months WHERE period=$1',[row.period]);
  }
 },120000);

 it('keeps the full source text but stops before AI when a recovered profile exceeds its preflight token budget',async()=>{
  for(const[k,v]of Object.entries({DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'15000',APIFY_TOKEN:'fixture-only',OPENAI_API_KEY:'fixture-only',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(k,v);
  external.probe.mockClear();external.ai.mockClear();external.retry=false;
  const row={...stoppedAudienceFixture(),id:randomUUID(),owner_email:`continue-large-${randomUUID()}@example.test`};
  const previous=(await query('SELECT * FROM live_budget_months WHERE period=$1',[row.period]))[0];
  await query('INSERT INTO live_budget_months(period,spent_yen,reserved_yen) VALUES($1,20,3000) ON CONFLICT(period) DO UPDATE SET spent_yen=20,reserved_yen=3000',[row.period]);
  await query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,checkpoint) VALUES($1,$2,$3,$4,$5,3000,'manual_check_required',$6)",[row.id,row.owner_email,randomUUID(),row.url,row.period,JSON.stringify(row.checkpoint)]);
  for(const op of stoppedOperations)await query('INSERT INTO live_operations(analysis_id,key,state) VALUES($1,$2,$3)',[row.id,op.key,op.state]);
  external.probe.mockImplementation(async(_client,config,journal,save,onItems)=>{
   const step=config.steps[0];expect(step.key).toBe('profiles');expect(step.limit).toBe(20);
   await onItems('profiles',step.input.usernames.map((username:string)=>({username,private:false,biography:Array.from({length:1500},(_,i)=>String.fromCharCode(0xE000+i)).join(''),latestPosts:[]})));
   journal.runs.push({key:'profiles',capUsd:step.cap,costUsd:step.cap,status:'verified',cleanup:'deleted',summary:{profileRecords:20}});journal.status='completed';await save();
  });
  try{
   await continueLiveAcquisition(row.owner_email,row.id,continuationPlan(row,stoppedOperations).review,{get:async()=>({status:async()=>({status:'errored'})}),create:async()=>({})});
   await runLiveStage(row.id,'profile-setup');await expect(runLiveStage(row.id,'profile-batch-0')).rejects.toThrow('AI_INPUT_LIMIT');await stopLive(row.id);
   expect(external.ai).not.toHaveBeenCalled();expect(external.probe).toHaveBeenCalledTimes(1);
   const current=(await query('SELECT * FROM live_analyses WHERE id=$1',[row.id]))[0];expect(current.checkpoint.profileInputs[0].biography.length).toBe(1500);expect(current.status).toBe('manual_check_required');expect(current.report).toBeNull();
   expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[row.period]))[0]).toEqual({spent_yen:20,reserved_yen:3000});
  }finally{
   await query('DELETE FROM live_analyses WHERE id=$1',[row.id]);if(previous)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[row.period,previous.spent_yen,previous.reserved_yen]);else await query('DELETE FROM live_budget_months WHERE period=$1',[row.period]);
  }
 },30000);

});
afterAll(()=>db.end());
