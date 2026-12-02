import {afterAll,afterEach,describe,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {db,query} from '../src/server/db';
const external=vi.hoisted(()=>({probe:vi.fn(),ai:vi.fn()}));
vi.mock('../scripts/lib/instagram-probe.mjs',async original=>({...await original<any>(),executeProbe:external.probe}));
vi.mock('../src/server/live/apify-client',()=>({liveApifyClient:()=>({})}));
vi.mock('openai',()=>({default:class{chat={completions:{create:external.ai}};}}));
import {continuationPlan,continueLiveAcquisition} from '../src/server/live/continuation';
import {runLiveStage} from '../src/server/live/pipeline';
import {liveView} from '../src/server/live/view';
import {stoppedAiFixture} from './fixtures/ai-continuation';
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks();});
describe.skipIf(process.env.RUN_DB_TESTS!=='true')('retained AI continuation with fake providers',()=>{
 it.each([false,true])('dispatches once and preserves the reservation and completed work (lost dispatch %s)',async lost=>{
  for(const[k,v]of Object.entries({DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'15000',APIFY_TOKEN:'fixture-only',OPENAI_API_KEY:'fixture-only',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(k,v);
  const {row,operations}=stoppedAiFixture(),oldId=row.id;row.id=randomUUID();row.owner_email=`ai-${randomUUID()}@example.test`;
  for(const key of ['profileContinuation','profileRepair','profileFormatRecovery'])row.checkpoint[key].workflowId=row.checkpoint[key].workflowId.replace(oldId,row.id);
  for(let i=145;i<=151;i++)Object.assign(row.checkpoint.profileInputs.find((p:any)=>p.username===row.checkpoint.names[i]),{private:false,biography:'女性。25歳。アイススケートが好きです。'});
  const cp=structuredClone(row.checkpoint),previous=(await query('SELECT * FROM live_budget_months WHERE period=$1',[row.period]))[0];
  await query('INSERT INTO live_budget_months(period,spent_yen,reserved_yen) VALUES($1,20,3000) ON CONFLICT(period) DO UPDATE SET spent_yen=20,reserved_yen=3000',[row.period]);
  await query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,checkpoint) VALUES($1,$2,$3,$4,$5,3000,'manual_check_required',$6)",[row.id,row.owner_email,randomUUID(),row.url,row.period,JSON.stringify(cp)]);
  for(const op of operations)await query('INSERT INTO live_operations(analysis_id,key,state) VALUES($1,$2,$3)',[row.id,op.key,op.state]);
  const get=vi.fn(async(_id:string)=>({status:async()=>({status:'errored'})})),create=vi.fn(async()=>{if(lost)throw Error('fixture lost dispatch');return {};});
  const calls=new Map<string,number>(),costs:number[]=[];
  external.ai.mockImplementation(async request=>{
   const payload=JSON.parse(request.messages[1].content),index=cp.names.indexOf(payload.username),attempt=(calls.get(payload.username)??0)+1;calls.set(payload.username,attempt);expect(index).toBeGreaterThanOrEqual(144);expect(index).toBeLessThanOrEqual(151);
   expect(request.max_completion_tokens).toBe(index===144||attempt===2?3200:1600);
   const finish=index===146||index===145&&attempt===1?'length':index===147?'content_filter':'stop',tokens=finish==='length'?request.max_completion_tokens:400;costs.push((500*.4+tokens*1.6)/1e6);
   const invalidText=index===149&&attempt===1,invalidLabel=index===150;
   const result={usage:{prompt_tokens:500,completion_tokens:tokens},choices:[{finish_reason:finish,message:{content:JSON.stringify({person:{gender:{value:'女性',confidence:.9,quote:'女性'},age:{value:'20代',confidence:.9,quote:'25歳'},interests:[{value:'アイススケート',confidence:.9,quote:'アイススケートが好きです'}]},findings:payload.criteria.map((c:any)=>({criterionId:c.id,status:c.id==='c1'?'match':'unknown',sourceIndex:c.id==='c1'?0:null,quote:c.id==='c1'?'アイススケートが好きです':null}))})}}]};
   if(invalidText)result.choices[0].message.content='\u0000';
   if(invalidLabel){const content=JSON.parse(result.choices[0].message.content);content.person.interests[0].value='アイス\ud800スケート';result.choices[0].message.content=JSON.stringify(content);}
   return result;
  });
  try{
   const plan=continuationPlan(row,operations),attempts=await Promise.allSettled(Array.from({length:4},()=>continueLiveAcquisition(row.owner_email,row.id,plan.review,{get,create})));
   expect(attempts.filter(r=>r.status==='fulfilled')).toHaveLength(lost?0:1);expect(create).toHaveBeenCalledExactlyOnceWith({id:`live-ai-${row.id}-144`,params:{id:row.id}});expect(get.mock.calls.every(call=>call[0]===cp.profileFormatRecovery.workflowId)).toBe(true);
   const started=(await query('SELECT * FROM live_analyses WHERE id=$1',[row.id]))[0];
   expect(started.checkpoint.aiContinuation).toMatchObject({index:144,retryCurrent:true,dispatch:lost?'unknown':'confirmed'});expect(started.checkpoint.audience.people).toEqual(cp.audience.people);expect(started.checkpoint.profileInputs).toEqual(cp.profileInputs);expect(started.checkpoint.profileJournal).toEqual(cp.profileJournal);expect(started.checkpoint.pendingResponse).toBeUndefined();
   await expect(continueLiveAcquisition(row.owner_email,row.id,plan.review,{get,create})).rejects.toThrow('CONTINUATION_UNAVAILABLE');expect(create).toHaveBeenCalledTimes(1);
   if(!lost){
    await runLiveStage(row.id,'acquire');await runLiveStage(row.id,'profile-setup');for(let batch=0;batch<51;batch++)await runLiveStage(row.id,`profile-batch-${batch}`);await runLiveStage(row.id,'profile-finish');
    for(let index=0;index<1009;index++)await runLiveStage(row.id,index);
    await runLiveStage(row.id,'finish');await runLiveStage(row.id,'finish');
    const finished=(await query('SELECT * FROM live_analyses WHERE id=$1',[row.id]))[0],view=liveView(finished);
    expect(finished.report.audience.people.slice(0,144)).toEqual(cp.audience.people);expect(finished.report.audience.people).toHaveLength(1009);expect(finished.report.campaignAssessment.people.slice(0,144)).toEqual(cp.campaign.people);
    expect(external.probe).not.toHaveBeenCalled();expect(external.ai).toHaveBeenCalledTimes(12);
    expect(finished.status).toBe('manual_check_required');expect(finished.actual_yen).toBeNull();expect(finished.cost_usd).toBeNull();expect(view.status).toBe('completed');expect(view.report?.profileCoverage).toEqual({requested:1009,received:959,unavailable:50});expect(view.report?.gender).toEqual({女性:9,不明:1000});expect(view.report?.aiQuality).toEqual({retried:5,incomplete:3,refused:1});
    expect(finished.checkpoint.aiCostUsd).toBeCloseTo(.1+costs.reduce((s,c)=>s+c,0));expect(finished.report.knownCostUsd).toBeCloseTo(cp.runs.reduce((s:number,r:any)=>s+r.costUsd,0)+cp.profileJournal.runs.reduce((s:number,r:any)=>s+r.costUsd,0)+cp.discardedProfileRuns[0].costUsd+finished.checkpoint.aiCostUsd);
    expect(await query("SELECT key,state FROM live_operations WHERE analysis_id=$1 AND key IN ('144','ai-resume-144') ORDER BY key",[row.id])).toEqual([{key:'144',state:'completed'},{key:'ai-resume-144',state:'completed'}]);
    expect(JSON.stringify(view)).not.toMatch(/quote|evidence|username|fixture-only/);
   }
   expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[row.period]))[0]).toEqual({spent_yen:20,reserved_yen:3000});
  }finally{
   await query('DELETE FROM live_analyses WHERE id=$1',[row.id]);if(previous)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[row.period,previous.spent_yen,previous.reserved_yen]);else await query('DELETE FROM live_budget_months WHERE period=$1',[row.period]);
  }
 },120000);
});
afterAll(()=>db.end());

describe.skipIf(process.env.RUN_DB_TESTS!=='true')('CPU boundary continuation using retained data',()=>{
 it.each([false,true])('continues only after person 523 and keeps the source and reservation (lost dispatch %s)',async lost=>{
  for(const[k,v]of Object.entries({DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'15000',APIFY_TOKEN:'fixture-only',OPENAI_API_KEY:'fixture-only',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(k,v);
  const {stoppedBoundaryFixture}=await import('./fixtures/analysis-boundary'),{orchestrateRemaining}=await import('../src/server/live/orchestrate');
  const {row,operations}=stoppedBoundaryFixture(),oldId=row.id;row.id=randomUUID();row.owner_email=`cpu-${randomUUID()}@example.test`;
  for(const key of ['profileContinuation','profileRepair','profileFormatRecovery','aiContinuation'])row.checkpoint[key].workflowId=row.checkpoint[key].workflowId.replace(oldId,row.id);
  Object.assign(row.checkpoint.profileInputs.find((p:any)=>p.username===row.checkpoint.names[523]),{private:false,biography:'女性。25歳。アイススケートが好きです。'});
  row.checkpoint.workflowFailure={stage:'workflow',reason:'WORKFLOW_CPU_LIMIT',step:'live-audience-522',recordedAt:'2026-11-30T13:00:00.000Z'};
  const cp=structuredClone(row.checkpoint),previous=(await query('SELECT * FROM live_budget_months WHERE period=$1',[row.period]))[0];
  await query('INSERT INTO live_budget_months(period,spent_yen,reserved_yen) VALUES($1,20,3000) ON CONFLICT(period) DO UPDATE SET spent_yen=20,reserved_yen=3000',[row.period]);
  await query("INSERT INTO live_analyses(id,owner_email,request_key,url,period,ceiling_yen,status,checkpoint) VALUES($1,$2,$3,$4,$5,3000,'manual_check_required',$6)",[row.id,row.owner_email,randomUUID(),row.url,row.period,JSON.stringify(cp)]);
  for(const op of operations)await query('INSERT INTO live_operations(analysis_id,key,state) VALUES($1,$2,$3)',[row.id,op.key,op.state]);
  const get=vi.fn(async(_id:string)=>({status:async()=>({status:'errored'})})),create=vi.fn(async()=>{if(lost)throw Error('fixture lost dispatch');return {};});
  external.ai.mockImplementation(async request=>{
   const payload=JSON.parse(request.messages[1].content);expect(payload.username).toBe(cp.names[523]);expect(request.max_completion_tokens).toBe(1600);
   return {usage:{prompt_tokens:500,completion_tokens:400},choices:[{finish_reason:'stop',message:{content:JSON.stringify({person:{gender:{value:'女性',confidence:.9,quote:'女性'},age:{value:'20代',confidence:.9,quote:'25歳'},interests:[]},findings:[]})}}]};
  });
  try{
   const plan=continuationPlan(row,operations);expect(plan.kind).toBe('remaining');
   const attempts=await Promise.allSettled(Array.from({length:4},()=>continueLiveAcquisition(row.owner_email,row.id,plan.review,{get,create})));
   expect(attempts.filter(r=>r.status==='fulfilled')).toHaveLength(lost?0:1);expect(create).toHaveBeenCalledExactlyOnceWith({id:`live-remaining-${row.id}-523`,params:{id:row.id,mode:'remaining',startIndex:523}});expect(get.mock.calls.every(call=>call[0]===cp.aiContinuation.workflowId)).toBe(true);
   const started=(await query('SELECT * FROM live_analyses WHERE id=$1',[row.id]))[0];expect(started.checkpoint.analysisContinuation).toMatchObject({index:523,dispatch:lost?'unknown':'confirmed'});expect(started.checkpoint.analysisContinuation.sourceWorkflowFailure).toEqual(cp.workflowFailure);expect(started.checkpoint.workflowFailure).toBeUndefined();expect(started.checkpoint.audience.people).toEqual(cp.audience.people);expect(started.checkpoint.profileInputs).toEqual(cp.profileInputs);
   await expect(continueLiveAcquisition(row.owner_email,row.id,plan.review,{get,create})).rejects.toThrow('CONTINUATION_UNAVAILABLE');expect(create).toHaveBeenCalledTimes(1);
   if(!lost){
    const stages:any[]=[];await orchestrateRemaining({async do<T>(_name:string,_options:any,fn:()=>Promise<T>){return fn();}},async stage=>{stages.push(stage);await runLiveStage(row.id,stage);if(stage===523){const saved=(await query('SELECT checkpoint FROM live_analyses WHERE id=$1',[row.id]))[0].checkpoint;expect(saved.profileInputs).toEqual(cp.profileInputs);expect(saved.profileJournal).toEqual(cp.profileJournal);expect(saved.pendingResponse).toBeUndefined();}},{startIndex:523,people:1009});
    expect(stages).toEqual([...Array.from({length:486},(_,i)=>523+i),'finish']);expect(external.probe).not.toHaveBeenCalled();expect(external.ai).toHaveBeenCalledTimes(1);
    const done=(await query('SELECT * FROM live_analyses WHERE id=$1',[row.id]))[0];expect(done.report.audience.people.slice(0,523)).toEqual(cp.audience.people);expect(done.report.campaignAssessment.people.slice(0,523)).toEqual(cp.campaign.people);expect(liveView(done).status).toBe('completed');expect(liveView(done).report?.profileCoverage).toEqual({requested:1009,received:959,unavailable:50});expect(done.actual_yen).toBeNull();expect(done.checkpoint.analysisContinuation.index).toBe(523);
    expect(done.checkpoint.aiCostUsd).toBeCloseTo(cp.aiCostUsd+(500*.4+400*1.6)/1e6);
   }
   expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[row.period]))[0]).toEqual({spent_yen:20,reserved_yen:3000});
  }finally{await query('DELETE FROM live_analyses WHERE id=$1',[row.id]);if(previous)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[row.period,previous.spent_yen,previous.reserved_yen]);else await query('DELETE FROM live_budget_months WHERE period=$1',[row.period]);}
 },120000);
});
