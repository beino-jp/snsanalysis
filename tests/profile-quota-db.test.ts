import {afterAll,afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {query,db} from '../src/server/db';
import {stoppedQuotaFixture} from './fixtures/profile-quota';
import {previewProfileQuota,resumeProfileQuota} from '../src/server/live/profile-quota-resume';
import {orchestrateProfiles} from '../src/server/live/orchestrate';
import {profileQuotaRange} from '../src/server/live/workflow-count';
const calls=vi.hoisted(()=>({probe:vi.fn(),ai:vi.fn()}));
vi.mock('../scripts/lib/instagram-probe.mjs',async original=>({...await original<any>(),executeProbe:calls.probe}));
vi.mock('openai',()=>({default:class{chat={completions:{create:calls.ai}};}}));
import {runLiveStage} from '../src/server/live/pipeline';
import {liveView} from '../src/server/live/view';
function provider(){return {user:()=>({get:async()=>({id:'fixture-account',isPaying:true,plan:{isEnabled:true}}),limits:async()=>({limits:{maxMonthlyUsageUsd:19},current:{monthlyUsageUsd:5}})}),runs:()=>({list:async()=>({items:[],offset:0,count:0,total:0})})};}
describe.skipIf(process.env.RUN_DB_TESTS!=='true')('profile quota recovery with local DB and fake providers',()=>{
 let row:any,operations:any[],previous:any;const owner=`quota-${randomUUID()}@example.test`;
 beforeEach(async()=>{
  for(const[k,v]of Object.entries({DEPLOY_TARGET:'local',DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'15000',APIFY_TOKEN:'fixture-only',OPENAI_API_KEY:'fixture-only',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(k,v);
  const fixture=stoppedQuotaFixture();row={...fixture.row,id:randomUUID(),owner_email:owner};operations=fixture.operations;calls.probe.mockReset();calls.ai.mockReset();
  previous=(await query('SELECT * FROM live_budget_months WHERE period=$1',[row.period]))[0];
  await query('INSERT INTO live_budget_months(period,spent_yen,reserved_yen) VALUES($1,20,3000) ON CONFLICT(period) DO UPDATE SET spent_yen=20,reserved_yen=3000',[row.period]);
  await query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,checkpoint) VALUES($1,$2,$3,$4,$5,3000,'manual_check_required',$6)",[row.id,owner,randomUUID(),row.url,row.period,JSON.stringify(row.checkpoint)]);
  for(const op of operations)await query('INSERT INTO live_operations(analysis_id,key,state) VALUES($1,$2,$3)',[row.id,op.key,op.state]);
 });
 afterEach(async()=>{await query('DELETE FROM live_analyses WHERE id=$1',[row.id]);if(previous)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[row.period,previous.spent_yen,previous.reserved_yen]);else await query('DELETE FROM live_budget_months WHERE period=$1',[row.period]);vi.unstubAllEnvs();});
 const binding=(create=vi.fn(async()=>({})))=>({create,get:vi.fn(async()=>({status:async()=>({status:'errored'})}))});
 it('keeps preview read-only and admits one continuation under four clicks while retaining profiles, costs and intents',async()=>{
  const workflow=binding(),before=(await query('SELECT * FROM live_analyses WHERE id=$1',[row.id]))[0],plan=await previewProfileQuota(owner,row.id,workflow,provider());
  expect(plan).toMatchObject({savedProfiles:19,remainingProfiles:388,unconfirmedCostCeilingUsd:0.052});expect(workflow.create).not.toHaveBeenCalled();expect((await query('SELECT * FROM live_analyses WHERE id=$1',[row.id]))[0]).toEqual(before);
  const results=await Promise.allSettled(Array.from({length:4},()=>resumeProfileQuota(owner,row.id,plan.review,workflow,provider())));expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
  expect(workflow.create).toHaveBeenCalledExactlyOnceWith({id:`live-profile-quota-${row.id}-1`,params:{id:row.id,mode:'profiles',startBatch:1}});
  const cp=(await query('SELECT checkpoint FROM live_analyses WHERE id=$1',[row.id]))[0].checkpoint;
  expect(cp.names).toEqual(row.checkpoint.names);expect(cp.runs).toEqual(row.checkpoint.runs);expect(cp.profileInputs).toEqual(row.checkpoint.profileInputs);expect(cp.profileJournal.runs).toEqual(row.checkpoint.profileJournal.runs.slice(0,1));expect(cp.profileQuotaRecovery.originalStart).toEqual(row.checkpoint.profileJournal.runs[1]);expect(cp.profileQuotaRecovery.dispatch).toBe('confirmed');
  expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[row.period]))[0]).toEqual({spent_yen:20,reserved_yen:3000});expect(await query('SELECT key,state FROM live_operations WHERE analysis_id=$1 ORDER BY key',[row.id])).toEqual([...operations].sort((a,b)=>a.key.localeCompare(b.key)));
 });
 it('never dispatches twice after an unknown create response',async()=>{
  const workflow=binding(vi.fn(async()=>{throw Error('fixture-lost-response');})),plan=await previewProfileQuota(owner,row.id,workflow,provider());
  await expect(resumeProfileQuota(owner,row.id,plan.review,workflow,provider())).rejects.toThrow('RECOVERY_DISPATCH_UNCONFIRMED');
  expect((await query('SELECT checkpoint FROM live_analyses WHERE id=$1',[row.id]))[0].checkpoint.profileQuotaRecovery.dispatch).toBe('unknown');
  await expect(resumeProfileQuota(owner,row.id,plan.review,workflow,provider())).rejects.toThrow();expect(workflow.create).toHaveBeenCalledTimes(1);
 });
 it('rejects ownership, active workflows, stale reviews and insufficient ledger capacity without starting',async()=>{
  const workflow=binding(),plan=await previewProfileQuota(owner,row.id,workflow,provider());
  await expect(resumeProfileQuota('peer@example.test',row.id,plan.review,workflow,provider())).rejects.toThrow();
  await expect(resumeProfileQuota(owner,row.id,'0'.repeat(64),workflow,provider())).rejects.toThrow();
  const active={...workflow,get:async()=>({status:async()=>({status:'running'})})};await expect(resumeProfileQuota(owner,row.id,plan.review,active,provider())).rejects.toThrow('RECOVERY_WORKFLOW_NOT_STOPPED');
  await query('UPDATE live_budget_months SET spent_yen=13000 WHERE period=$1',[row.period]);await expect(resumeProfileQuota(owner,row.id,plan.review,workflow,provider())).rejects.toThrow();
  expect(workflow.create).not.toHaveBeenCalled();expect((await query('SELECT status FROM live_analyses WHERE id=$1',[row.id]))[0].status).toBe('manual_check_required');
 });
 it('finishes all 408 retained targets from batch 1 without reacquiring the first batch or the post, likes and comments',async()=>{
  const workflow=binding(),plan=await previewProfileQuota(owner,row.id,workflow,provider());await resumeProfileQuota(owner,row.id,plan.review,workflow,provider());
  calls.probe.mockImplementation(async(_client,plan,journal,save,onItems)=>{
   expect(plan.steps).toHaveLength(1);const step=plan.steps[0];expect(step.key).toBe('profiles');expect(step.input.usernames.some((n:string)=>row.checkpoint.names.slice(0,20).includes(n))).toBe(false);
   const items=step.input.usernames.map((username:string,i:number)=>({username,private:true,biography:'',latestPosts:[],...i===step.input.usernames.length-1?{unavailable:true}:{}}));
   await onItems('profiles',items);journal.runs.push({key:'profiles',actor:step.actor,runId:`fixture-quota-${journal.runs.length}`,capUsd:step.cap,costUsd:0.001,status:'verified',phase:'verified',cleanup:'deleted',datasetTotal:items.length-1,summary:{profileRecords:items.length-1,validProfileRecords:items.length-1,unavailableProfiles:1}});journal.status='completed';await save();
  });
  calls.ai.mockImplementation(async request=>{
   const payload=JSON.parse(request.messages[1].content),unknown={value:'不明',confidence:0,quote:null};
   return {usage:{prompt_tokens:100,completion_tokens:100},choices:[{finish_reason:'stop',message:{content:JSON.stringify({person:{gender:unknown,age:unknown,interests:[]},findings:payload.criteria.map((c:any)=>({criterionId:c.id,status:'unknown',sourceIndex:null,quote:null}))})}}]};
  });
  const current=(await query('SELECT * FROM live_analyses WHERE id=$1',[row.id]))[0],range=profileQuotaRange(current,1),stages:any[]=[];
  const step={do:async(_name:string,_options:any,fn:()=>Promise<any>)=>fn()};
  await orchestrateProfiles(step,async stage=>{stages.push(stage);await runLiveStage(row.id,stage);},range);
  expect(calls.probe).toHaveBeenCalledTimes(20);expect(calls.ai).toHaveBeenCalledTimes(1);expect(stages).not.toContain('acquire');expect(stages).not.toContain('profile-batch-0');
  const finished=(await query('SELECT * FROM live_analyses WHERE id=$1',[row.id]))[0],view=liveView(finished);
  expect(view.status).toBe('completed');expect(view.report?.analyzedPeople).toBe(408);expect(view.report?.gender.女性).toBe(1);expect(view.report?.age['20代']).toBe(1);expect(finished.report.unconfirmedCostCeilingUsd).toBe(0.052);expect(finished.actual_yen).toBeNull();expect(finished.checkpoint.profileQuotaRecovery.originalStart).toEqual(row.checkpoint.profileJournal.runs[1]);
  expect((await query("SELECT key,state FROM live_operations WHERE analysis_id=$1 AND key IN ('profile-batch-0','profile-batch-1','profile-quota-1') ORDER BY key",[row.id]))).toEqual([{key:'profile-batch-0',state:'completed'},{key:'profile-batch-1',state:'completed'},{key:'profile-quota-1',state:'completed'}]);
  expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[row.period]))[0]).toEqual({spent_yen:20,reserved_yen:3000});
 },90000);
});
afterAll(()=>db.end());
