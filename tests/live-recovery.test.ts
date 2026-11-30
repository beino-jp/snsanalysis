import {afterAll,afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {recoverablePreflight} from '../src/server/live/recovery-state';
import {recoverLivePreflight} from '../src/server/live/recovery';
import {reserveLive} from '../src/server/live/budget';
import {paidOnce} from '../src/server/live/pipeline';
import {query,db} from '../src/server/db';

const intent=[{key:'acquire',state:'started'}];
function fixture(){return {
 period:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date()),
 status:'manual_check_required',actual_yen:null,cost_usd:null,report:null,completed_at:null,ceiling_yen:300,
 checkpoint:{startedAt:'2026-11-29T00:00:00Z',status:'created',runs:[],comments:[],aiCostUsd:0,audience:{version:1,source:'public-profile-text',analyzedAt:'2026-11-29T00:00:00Z',people:[]}},
};}
it('allows only the complete, empty acquisition preflight evidence, not missing data or later stages',()=>{
 expect(recoverablePreflight(fixture(),intent)).toBe(true);
 for(const replacement of [{checkpoint:{}},{checkpoint:null},{actual_yen:0},{cost_usd:0},{report:{}},{completed_at:new Date()},{status:'acquiring'},{ceiling_yen:301},{period:'2000-01'}]){
  expect(recoverablePreflight({...fixture(),...replacement},intent)).toBe(false);
 }
 for(const replacement of [{status:'ready'},{runs:[{status:'starting'}]},{runs:[{status:'start_unknown'}]},{runs:[{runId:'fixture-run',cleanup:'deleted'}]},{runs:null},{comments:[{}]},{profileJournal:{runs:[]}},{pendingResponse:{}},{names:[]},{aiCostUsd:0.01},{recovery:{}},{audience:{people:[]}},{startedAt:'invalid'}]){
  expect(recoverablePreflight({...fixture(),checkpoint:{...fixture().checkpoint,...replacement}},intent)).toBe(false);
 }
 for(const ops of [[],[{key:'acquire',state:'completed'}],[...intent,{key:'profiles',state:'started'}],[...intent,{key:'0',state:'started'}]]){
  expect(recoverablePreflight(fixture(),ops)).toBe(false);
 }
});

it('keeps strict preflight recovery compatible with sanitized failure metadata, without admitting later paid work',()=>{
 const row=fixture();
 const withFailure={...row,checkpoint:{...row.checkpoint,failure:{stage:'acquire',reason:'PROVIDER_HTTP_503'}}};
 expect(recoverablePreflight(withFailure,intent)).toBe(true);
 for(const failure of [{stage:'profiles',reason:'ACTOR_NOT_SUCCEEDED'},{stage:'acquire',reason:'private-token'},{stage:'acquire',reason:'UNCLASSIFIED',extra:'private-response'}])expect(recoverablePreflight({...withFailure,checkpoint:{...withFailure.checkpoint,failure}},intent)).toBe(false);
 expect(recoverablePreflight({...withFailure,checkpoint:{...withFailure.checkpoint,runs:[{runId:'fixture-run'}]}},intent)).toBe(false);
});

describe.skipIf(process.env.RUN_DB_TESTS!=='true')('preflight recovery with PostgreSQL and fake Workflow binding',()=>{
 const owner=`recovery-${randomUUID()}@example.test`;
 let id:string,period:string,previous:Record<string,any>|undefined;
 beforeEach(async()=>{
  for(const[k,v]of Object.entries({DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'300',APIFY_TOKEN:'test',OPENAI_API_KEY:'test',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(k,v);
  period=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
  previous=(await query('SELECT * FROM live_budget_months WHERE period=$1',[period]))[0];
  await query('INSERT INTO live_budget_months(period) VALUES($1) ON CONFLICT(period) DO UPDATE SET spent_yen=0,reserved_yen=0',[period]);
  id=(await reserveLive(owner,{url:'https://www.instagram.com/p/RECOVERY_FIXTURE/',requestKey:randomUUID(),confirmed:true})).id;
  await query("UPDATE live_analyses SET status='manual_check_required',checkpoint=$2 WHERE id=$1",[id,JSON.stringify(fixture().checkpoint)]);
  await query("INSERT INTO live_operations(analysis_id,key,state) VALUES($1,'acquire','started')",[id]);
 });
 afterEach(async()=>{
  await query('DELETE FROM live_analyses WHERE owner_email=$1',[owner]);
  if(previous)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[period,previous.spent_yen,previous.reserved_yen]);
  else await query('DELETE FROM live_budget_months WHERE period=$1',[period]);
  vi.unstubAllEnvs();
 });
 function binding(status='errored'){
  return {get:vi.fn(async()=>({status:async()=>({status})})),create:vi.fn(async(_input:unknown)=>({}))};
 }
 async function balances(){return (await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[period]))[0];}
 it('reuses the analysis/reservation with a new Workflow, archives its preflight, and admits concurrent recovery only once',async()=>{
  const workflow=binding();
  const attempts=await Promise.allSettled([recoverLivePreflight(owner,id,workflow),recoverLivePreflight(owner.toUpperCase(),id,workflow)]);
  expect(attempts.filter(a=>a.status==='fulfilled')).toHaveLength(1);
  expect(workflow.get).toHaveBeenCalledWith(`live-${id}`);
  expect(workflow.create).toHaveBeenCalledExactlyOnceWith({id:`live-recovery-${id}`,params:{id}});
  const rows=await query('SELECT * FROM live_analyses WHERE owner_email=$1',[owner]);
  expect(rows).toHaveLength(1);expect(rows[0]).toMatchObject({id,status:'queued',actual_yen:null,checkpoint:{recovery:{sourceStatus:'errored',dispatch:'confirmed'}}});
  expect(await balances()).toEqual({spent_yen:0,reserved_yen:300});
  expect(await query('SELECT key,state FROM live_operations WHERE analysis_id=$1',[id])).toEqual([{key:'preflight-before-recovery',state:'started'}]);
  const provider=vi.fn(async()=>{});
  await paidOnce(id,'acquire',provider);await paidOnce(id,'acquire',provider);
  expect(provider).toHaveBeenCalledTimes(1);
  await expect(recoverLivePreflight(owner,id,workflow)).rejects.toThrow('RECOVERY_ALREADY_REQUESTED');
 });
 it('does not re-dispatch after an ambiguous create and retains both intent and reservation',async()=>{
  const workflow=binding();workflow.create.mockRejectedValue(Error('unknown create result'));
  await expect(recoverLivePreflight(owner,id,workflow)).rejects.toThrow('RECOVERY_DISPATCH_UNCONFIRMED');
  await expect(recoverLivePreflight(owner,id,workflow)).rejects.toThrow('RECOVERY_ALREADY_REQUESTED');
  expect(workflow.create).toHaveBeenCalledTimes(1);
  const row=(await query('SELECT * FROM live_analyses WHERE id=$1',[id]))[0];
  expect(row.status).toBe('queued');expect(row.checkpoint.recovery.dispatch).toBe('unknown');
  expect(await balances()).toEqual({spent_yen:0,reserved_yen:300});
 });
 it('does not roll a running recovery back to stopped when create acknowledgement is lost',async()=>{
  const workflow=binding();workflow.create.mockImplementation(async()=>{
   await query("UPDATE live_analyses SET status='acquiring' WHERE id=$1",[id]);throw Error('ack lost');
  });
  await expect(recoverLivePreflight(owner,id,workflow)).rejects.toThrow('RECOVERY_DISPATCH_UNCONFIRMED');
  expect((await query('SELECT status,error FROM live_analyses WHERE id=$1',[id]))[0]).toEqual({status:'acquiring',error:null});
 });
 it('fails closed for active/unknown Workflow states and an unavailable status service',async()=>{
  for(const state of ['queued','running','paused','waiting','waitingForPause','rollingBack','complete','unknown']){
   const workflow=binding(state);
   await expect(recoverLivePreflight(owner,id,workflow)).rejects.toThrow('RECOVERY_WORKFLOW_NOT_STOPPED');
   expect(workflow.create).not.toHaveBeenCalled();
  }
  const unavailable=binding();unavailable.get.mockRejectedValue(Error('service unavailable'));
  await expect(recoverLivePreflight(owner,id,unavailable)).rejects.toThrow();expect(unavailable.create).not.toHaveBeenCalled();
  expect((await query('SELECT status FROM live_analyses WHERE id=$1',[id]))[0].status).toBe('manual_check_required');
 });
 it('denies other owners, disabled execution, missing reservations, or a journal changed during the status check',async()=>{
  const workflow=binding();
  await expect(recoverLivePreflight('another@example.test',id,workflow)).rejects.toThrow('RECOVERY_UNAVAILABLE');
  expect(workflow.get).not.toHaveBeenCalled();
  vi.stubEnv('LIVE_ANALYSIS_ENABLED','false');
  await expect(recoverLivePreflight(owner,id,workflow)).rejects.toThrow('LIVE_DISABLED');
  vi.stubEnv('LIVE_ANALYSIS_ENABLED','true');
  await query('UPDATE live_budget_months SET reserved_yen=0 WHERE period=$1',[period]);
  await expect(recoverLivePreflight(owner,id,workflow)).rejects.toThrow('RECOVERY_UNAVAILABLE');
  await query('UPDATE live_budget_months SET reserved_yen=300 WHERE period=$1',[period]);
  workflow.get.mockImplementation(async()=>({status:async()=>{
   await query("UPDATE live_analyses SET checkpoint=jsonb_set(checkpoint,'{runs}',$2) WHERE id=$1",[id,JSON.stringify([{status:'start_unknown'}])]);return {status:'errored'};
  }}));
  await expect(recoverLivePreflight(owner,id,workflow)).rejects.toThrow('RECOVERY_UNAVAILABLE');
  expect(workflow.create).not.toHaveBeenCalled();
  expect(await query('SELECT key,state FROM live_operations WHERE analysis_id=$1',[id])).toEqual(intent);
 });
});
afterAll(()=>db.end());
