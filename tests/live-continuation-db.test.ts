import {afterAll,afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {query,db} from '../src/server/db';
import {continuationPlan,continueLiveAcquisition} from '../src/server/live/continuation';
import {stoppedAudienceFixture,stoppedOperations} from './fixtures/continuation';
import {stoppedRetryFixture} from './fixtures/profile-retry';
import {stoppedReadbackFixture} from './fixtures/profile-readback';
describe.skipIf(process.env.RUN_DB_TESTS!=='true')('guarded continuation with a local database and fake workflow',()=>{
 const owner=`continuation-${randomUUID()}@example.test`;let row:any,previous:any;
 beforeEach(async()=>{
  for(const[k,v]of Object.entries({DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'15000',APIFY_TOKEN:'fixture-only',OPENAI_API_KEY:'fixture-only',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(k,v);
  row={...stoppedAudienceFixture(),id:randomUUID(),owner_email:owner};
  previous=(await query('SELECT * FROM live_budget_months WHERE period=$1',[row.period]))[0];
  await query('INSERT INTO live_budget_months(period,spent_yen,reserved_yen) VALUES($1,20,3000) ON CONFLICT(period) DO UPDATE SET spent_yen=20,reserved_yen=3000',[row.period]);
  await query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,checkpoint) VALUES($1,$2,$3,$4,$5,3000,'manual_check_required',$6)",[row.id,owner,randomUUID(),row.url,row.period,JSON.stringify(row.checkpoint)]);
  for(const op of stoppedOperations)await query('INSERT INTO live_operations(analysis_id,key,state) VALUES($1,$2,$3)',[row.id,op.key,op.state]);
 });
 afterEach(async()=>{
  await query('DELETE FROM live_analyses WHERE id=$1',[row.id]);
  if(previous)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[row.period,previous.spent_yen,previous.reserved_yen]);else await query('DELETE FROM live_budget_months WHERE period=$1',[row.period]);vi.unstubAllEnvs();
 });
 it('dispatches at most one new workflow under concurrent clicks and retains the same reservation and original acquisition',async()=>{
  const create=vi.fn(async()=>({})),binding={get:vi.fn(async()=>({status:async()=>({status:'errored'})})),create};
  const plan=continuationPlan(row,stoppedOperations);
  const attempts=await Promise.allSettled(Array.from({length:4},()=>continueLiveAcquisition(owner,row.id,plan.review,binding)));
  expect(attempts.filter(a=>a.status==='fulfilled')).toHaveLength(1);expect(create).toHaveBeenCalledTimes(1);
  const current=(await query('SELECT * FROM live_analyses WHERE id=$1',[row.id]))[0];expect(current.status).toBe('queued');expect(current.checkpoint.executionVersion).toBe(2);expect(current.checkpoint.names).toEqual(row.checkpoint.names);expect(current.checkpoint.runs).toEqual(row.checkpoint.runs);expect(current.checkpoint.previousProfileRuns).toEqual(row.checkpoint.profileJournal.runs);expect(current.checkpoint.profileJournal).toBeUndefined();
  expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[row.period]))[0]).toEqual({spent_yen:20,reserved_yen:3000});
  expect(await query('SELECT key,state FROM live_operations WHERE analysis_id=$1 ORDER BY key',[row.id])).toEqual(stoppedOperations);
 });
 it('keeps an uncertain dispatch marked and never repeats create after a lost response',async()=>{
  const create=vi.fn(async()=>{throw Error('private-provider-response');}),binding={get:async()=>({status:async()=>({status:'errored'})}),create},plan=continuationPlan(row,stoppedOperations);
  await expect(continueLiveAcquisition(owner,row.id,plan.review,binding)).rejects.toThrow('RECOVERY_DISPATCH_UNCONFIRMED');
  expect((await query('SELECT checkpoint FROM live_analyses WHERE id=$1',[row.id]))[0].checkpoint.profileContinuation.dispatch).toBe('unknown');
  await expect(continueLiveAcquisition(owner,row.id,plan.review,binding)).rejects.toThrow('CONTINUATION_UNAVAILABLE');expect(create).toHaveBeenCalledTimes(1);
 });
 it('rejects foreign owners, stale snapshots and an active old workflow before dispatch',async()=>{
  const create=vi.fn(),binding={get:async()=>({status:async()=>({status:'running'})}),create},plan=continuationPlan(row,stoppedOperations);
  await expect(continueLiveAcquisition('other@example.test',row.id,plan.review,binding)).rejects.toThrow();
  await expect(continueLiveAcquisition(owner,row.id,'0'.repeat(64),binding)).rejects.toThrow();
  await expect(continueLiveAcquisition(owner,row.id,plan.review,binding)).rejects.toThrow('RECOVERY_WORKFLOW_NOT_STOPPED');
  expect(create).not.toHaveBeenCalled();expect((await query('SELECT status FROM live_analyses WHERE id=$1',[row.id]))[0].status).toBe('manual_check_required');
 });
 it.each([['readback',false],['readback',true],['retry',false],['retry',true]] as const)('preserves saved profiles and intent while dispatching one %s workflow (lost response %s)',async(mode,lost)=>{
  const stopped=mode==='retry'?stoppedRetryFixture():stoppedReadbackFixture();row.checkpoint=stopped.row.checkpoint;row.checkpoint.profileContinuation.workflowId=`live-profile-continuation-${row.id}`;
  if(mode==='retry')row.checkpoint.profileRepair.workflowId=`live-profile-repair-${row.id}`;
  await query('UPDATE live_analyses SET checkpoint=$2 WHERE id=$1',[row.id,JSON.stringify(row.checkpoint)]);
  await query('DELETE FROM live_operations WHERE analysis_id=$1',[row.id]);
  for(const op of stopped.operations)await query('INSERT INTO live_operations(analysis_id,key,state) VALUES($1,$2,$3)',[row.id,op.key,op.state]);
  const get=vi.fn(async(_id:string)=>({status:async()=>({status:'errored'})})),create=vi.fn(async()=>{if(lost)throw Error('fixture-lost-response');return {};});
  const review=continuationPlan(row,stopped.operations).review;
  await Promise.allSettled(Array.from({length:4},()=>continueLiveAcquisition(owner,row.id,review,{get,create})));
  expect(create).toHaveBeenCalledExactlyOnceWith({id:mode==='retry'?`live-profile-format-${row.id}-26`:`live-profile-repair-${row.id}`,params:{id:row.id}});expect(get.mock.calls.every(call=>call[0]===(mode==='retry'?row.checkpoint.profileRepair.workflowId:row.checkpoint.profileContinuation.workflowId))).toBe(true);
  const current=(await query('SELECT * FROM live_analyses WHERE id=$1',[row.id]))[0];
  expect(current.checkpoint.profileInputs).toEqual(row.checkpoint.profileInputs);if(mode==='retry'){expect(current.checkpoint.profileJournal.runs).toEqual(row.checkpoint.profileJournal.runs.slice(0,26));expect(current.checkpoint.discardedProfileRuns).toEqual([row.checkpoint.profileJournal.runs[26]]);}else expect(current.checkpoint.profileJournal).toEqual(row.checkpoint.profileJournal);
  expect(current.checkpoint[mode==='retry'?'profileFormatRecovery':'profileRepair']).toMatchObject({batch:mode==='retry'?26:2,dispatch:lost?'unknown':'confirmed'});
  expect((await query("SELECT state FROM live_operations WHERE analysis_id=$1 AND key=$2",[row.id,mode==='retry'?'profile-batch-26':'profile-batch-2']))[0].state).toBe('started');
  expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[row.period]))[0]).toEqual({spent_yen:20,reserved_yen:3000});
  await expect(continueLiveAcquisition(owner,row.id,review,{get,create})).rejects.toThrow('CONTINUATION_UNAVAILABLE');expect(create).toHaveBeenCalledTimes(1);
 });
});
afterAll(()=>db.end());
