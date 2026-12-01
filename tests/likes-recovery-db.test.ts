import {afterAll,afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {query,db} from '../src/server/db';
import {stoppedLikersFixture} from './fixtures/likes-recovery';
import {likesRecoveryPlan,resumeDeletedLikers} from '../src/server/live/likes-recovery';
import {orchestrateLive} from '../src/server/live/orchestrate';
const calls=vi.hoisted(()=>({probe:vi.fn(),ai:vi.fn()}));
vi.mock('../scripts/lib/instagram-probe.mjs',async original=>({...await original<any>(),executeProbe:calls.probe}));
vi.mock('openai',()=>({default:class{chat={completions:{create:calls.ai}};}}));
import {runLiveStage} from '../src/server/live/pipeline';
import {liveView} from '../src/server/live/view';
describe.skipIf(process.env.RUN_DB_TESTS!=='true')('deleted liker recovery with local DB and fake services',()=>{
 let row:any,operations:any[],previous:any;const owner=`likes-${randomUUID()}@example.test`;
 const binding=(create=vi.fn(async()=>({})))=>({create,get:vi.fn(async()=>({status:async()=>({status:'errored'})}))});
 const reader=()=>({run:vi.fn(()=>({get:vi.fn(async()=>undefined)}))});
 beforeEach(async()=>{
  for(const[k,v]of Object.entries({DEPLOY_TARGET:'local',DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'15000',APIFY_TOKEN:'fixture-only',OPENAI_API_KEY:'fixture-only',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(k,v);
  const fixture=stoppedLikersFixture();row={...fixture.row,id:randomUUID(),owner_email:owner};operations=fixture.operations;calls.probe.mockReset();calls.ai.mockReset();
  previous=(await query('SELECT * FROM live_budget_months WHERE period=$1',[row.period]))[0];
  await query('INSERT INTO live_budget_months(period,spent_yen,reserved_yen) VALUES($1,20,3000) ON CONFLICT(period) DO UPDATE SET spent_yen=20,reserved_yen=3000',[row.period]);
  await query('INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,checkpoint) VALUES($1,$2,$3,$4,$5,3000,$6,$7)',[row.id,owner,randomUUID(),row.url,row.period,row.status,JSON.stringify(row.checkpoint)]);
  await query('INSERT INTO live_operations(analysis_id,key,state) VALUES($1,$2,$3)',[row.id,'acquire','started']);
 });
 afterEach(async()=>{
  await query('DELETE FROM live_analyses WHERE id=$1',[row.id]);
  if(previous)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[row.period,previous.spent_yen,previous.reserved_yen]);else await query('DELETE FROM live_budget_months WHERE period=$1',[row.period]);vi.unstubAllEnvs();
 });
 it('admits one workflow under concurrent clicks, keeping saved acquisition and the original reservation/intent',async()=>{
  const workflow=binding(),plan=likesRecoveryPlan(row,operations),r=reader();
  const results=await Promise.allSettled(Array.from({length:4},()=>resumeDeletedLikers(owner,row.id,plan.review,workflow,r)));
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);expect(workflow.create).toHaveBeenCalledExactlyOnceWith({id:`live-likes-recovery-${row.id}`,params:{id:row.id,mode:'likes'}});
  const cp=(await query('SELECT checkpoint FROM live_analyses WHERE id=$1',[row.id]))[0].checkpoint;
  expect(cp.runs).toEqual(row.checkpoint.runs.slice(0,2));expect(cp.comments).toEqual(row.checkpoint.comments);expect(cp.names).toEqual(row.checkpoint.names);expect(cp.acquisitionRecovery.originalStart).toEqual(row.checkpoint.runs[2]);expect(cp.acquisitionRecovery.dispatch).toBe('confirmed');
  expect(await query('SELECT key,state FROM live_operations WHERE analysis_id=$1',[row.id])).toEqual(operations);
  expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[row.period]))[0]).toEqual({spent_yen:20,reserved_yen:3000});
 });
 it('never dispatches twice after an ambiguous workflow start',async()=>{
  const workflow=binding(vi.fn(async()=>{throw Error('lost-response');})),plan=likesRecoveryPlan(row,operations);
  await expect(resumeDeletedLikers(owner,row.id,plan.review,workflow,reader())).rejects.toThrow('RECOVERY_DISPATCH_UNCONFIRMED');
  await expect(resumeDeletedLikers(owner,row.id,plan.review,workflow,reader())).rejects.toThrow();expect(workflow.create).toHaveBeenCalledTimes(1);
  expect((await query('SELECT checkpoint FROM live_analyses WHERE id=$1',[row.id]))[0].checkpoint.acquisitionRecovery.dispatch).toBe('unknown');
 });
 it('refuses ownership, stale review, live prior runs, active workflows and insufficient reserved budget before dispatch',async()=>{
  const workflow=binding(),plan=likesRecoveryPlan(row,operations);
  await expect(resumeDeletedLikers('other@example.test',row.id,plan.review,workflow,reader())).rejects.toThrow();
  await expect(resumeDeletedLikers(owner,row.id,'0'.repeat(64),workflow,reader())).rejects.toThrow();
  await expect(resumeDeletedLikers(owner,row.id,plan.review,workflow,{run:()=>({get:async()=>({status:'RUNNING'})})})).rejects.toThrow('LIKES_PRIOR_RUN_UNCONFIRMED');
  await expect(resumeDeletedLikers(owner,row.id,plan.review,{...workflow,get:async()=>({status:async()=>({status:'running'})})},reader())).rejects.toThrow('RECOVERY_WORKFLOW_NOT_STOPPED');
  await query('UPDATE live_budget_months SET reserved_yen=2999 WHERE period=$1',[row.period]);await expect(resumeDeletedLikers(owner,row.id,plan.review,workflow,reader())).rejects.toThrow();
  expect(workflow.create).not.toHaveBeenCalled();expect((await query('SELECT status FROM live_analyses WHERE id=$1',[row.id]))[0].status).toBe('manual_check_required');
 });
 it('finishes 1000 liker records plus saved comments without reacquiring post/comments or losing unknown prior charges',async()=>{
  const workflow=binding(),plan=likesRecoveryPlan(row,operations);await resumeDeletedLikers(owner,row.id,plan.review,workflow,reader());
  calls.probe.mockImplementation(async(_client,plan,journal,save,onItems)=>{
   expect(plan.steps).toHaveLength(1);const s=plan.steps[0];
   if(s.key==='likes'){
    expect(s.input.resultsLimit).toBe(1000);const items=Array.from({length:1000},(_,i)=>({username:i<5?`comment_fixture_${i}`:`like_fixture_${i}`,userId:String(i<5?500+i:10000+i)}));
    await onItems('likes',items);journal.runs.push({key:'likes',actor:s.actor,runId:'fixture_new_likes',capUsd:1.32,costUsd:0.5,status:'verified',phase:'verified',cleanup:'deleted',summary:{likerRecords:1000}});
   }else{
    expect(s.key).toBe('profiles');const items=s.input.usernames.map((username:string)=>({username,private:username!=='comment_fixture_0',biography:username==='comment_fixture_0'?'女性。25歳。旅行が趣味です。':'',latestPosts:[]}));
    await onItems('profiles',items);journal.runs.push({key:'profiles',actor:s.actor,runId:`fixture_profile_${journal.runs.length}`,capUsd:s.cap,costUsd:0.001,status:'verified',phase:'verified',cleanup:'deleted',datasetTotal:items.length,summary:{profileRecords:items.length,validProfileRecords:items.length,unavailableProfiles:0}});
   }journal.status='completed';await save();
  });
  calls.ai.mockImplementation(async request=>{
   const payload=JSON.parse(request.messages[1].content),unknown={value:'不明',confidence:0,quote:null};
   return {usage:{prompt_tokens:100,completion_tokens:100},choices:[{finish_reason:'stop',message:{content:JSON.stringify({person:{gender:unknown,age:unknown,interests:[]},findings:payload.criteria.map((c:any)=>({criterionId:c.id,status:'unknown',sourceIndex:null,quote:null}))})}}]};
  });
  const step={do:async(_name:string,_options:any,fn:()=>Promise<any>)=>fn()},stages:any[]=[];
  await orchestrateLive(step,true,async stage=>{stages.push(stage);await runLiveStage(row.id,stage);},async()=> (await query('SELECT checkpoint FROM live_analyses WHERE id=$1',[row.id]))[0].checkpoint.names.length,'acquire-likes-retry');
  const finished=(await query('SELECT * FROM live_analyses WHERE id=$1',[row.id]))[0],view=liveView(finished);
  expect(view.status).toBe('completed');expect(view.report?.analyzedPeople).toBe(1005);expect(view.report?.engagement).toMatchObject({identifiedLikers:1000,commentPeople:10,bothPeople:5});
  expect(calls.probe).toHaveBeenCalledTimes(52);expect(calls.ai).toHaveBeenCalledTimes(1);expect(stages).not.toContain('acquire');expect(stages).not.toContain('profiles');
  expect(finished.report.unconfirmedCostCeilingUsd).toBe(1.32);expect(finished.actual_yen).toBeNull();expect(finished.checkpoint.acquisitionRecovery.originalStart).toEqual(row.checkpoint.runs[2]);expect(finished.report.comments.map((c:any)=>({username:c.username,text:c.text}))).toEqual(row.checkpoint.comments.map((c:any)=>({username:c.username,text:c.text})));
  expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[row.period]))[0]).toEqual({spent_yen:20,reserved_yen:3000});
  const before=calls.probe.mock.calls.length;await runLiveStage(row.id,'acquire-likes-retry');expect(calls.probe).toHaveBeenCalledTimes(before);
  expect(JSON.stringify(view)).not.toMatch(/fixture_likes|comment_fixture_|costUsd|USD|ceilingYen/);
 },120000);
});
afterAll(()=>db.end());
