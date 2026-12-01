import { afterAll,afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import {readFileSync} from 'node:fs';
import { query,db } from '../src/server/db';
import { liveLimits,reserveLive,settleLive,ownedLive,canReserveLive,expandedBudgetReady } from '../src/server/live/budget';
import { paidOnce } from '../src/server/live/pipeline';
import {liveView} from '../src/server/live/view';
function config(){
  for(const [k,v] of Object.entries({LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'300',DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',APIFY_TOKEN:'test',OPENAI_API_KEY:'test',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(k,v);
}
afterEach(()=>vi.unstubAllEnvs());
it('refuses live analysis without explicit enablement, reviewed prices and invitation-only authentication',()=>{
  config();expect(()=>liveLimits()).not.toThrow();
  for(const [key,value] of [['DEMO_AUTH','true'],['LIVE_ANALYSIS_ENABLED','false'],['LIVE_MONTHLY_API_BUDGET_YEN','15001'],['OPENAI_MODEL','another-model'],['OPENAI_INPUT_USD_PER_MILLION','1']]){
    config();vi.stubEnv(key,value);expect(()=>liveLimits()).toThrow();
  }
});
describe.skipIf(process.env.RUN_DB_TESTS!=='true')('live budget and durable intent',()=>{
  const owner=`budget-${randomUUID()}@example.test`;
  // Isolate ledger balances transactionally from unrelated fixture jobs.
  let period:string,old:{spent_yen:number;reserved_yen:number}|undefined;
  beforeEach(async()=>{
    config();period=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
    old=(await query<any>('SELECT * FROM live_budget_months WHERE period=$1',[period]))[0];
    await query('INSERT INTO live_budget_months(period) VALUES($1) ON CONFLICT(period) DO UPDATE SET spent_yen=0,reserved_yen=0',[period]);
  });
  afterEach(async()=>{
    await query('DELETE FROM live_analyses WHERE owner_email=$1',[owner]);
    if(old)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[period,old.spent_yen,old.reserved_yen]);
    else await query('DELETE FROM live_budget_months WHERE period=$1',[period]);
  });
  const request=(tag:string)=>({url:`https://www.instagram.com/p/TEST_${tag}/`,requestKey:randomUUID(),confirmed:true as const});
  it('admits one fresh analysis after a finished billing-pending result without releasing its old reservation',async()=>{
    vi.stubEnv('LIVE_MONTHLY_API_BUDGET_YEN','15000');
    const input={...request('BILLING_PENDING'),scopeMode:'available_likes' as const},previous=await reserveLive(owner,input);
    const report={source:'server-analysis',scopeMode:'available_likes',analysisFinished:true,billingPending:true,unconfirmedCostCeilingUsd:1.3};
    await query("UPDATE live_analyses SET status='manual_check_required',report=$2 WHERE id=$1",[previous.id,JSON.stringify(report)]);
    expect(liveView((await ownedLive(owner,previous.id))[0]).status).toBe('completed');
    const before=(await query('SELECT * FROM live_analyses WHERE id=$1',[previous.id]))[0];
    const next=await Promise.all(Array.from({length:4},()=>reserveLive(owner,{...input,requestKey:randomUUID()})));
    expect(next.filter(r=>r.created)).toHaveLength(1);expect(new Set(next.map(r=>r.id)).size).toBe(1);expect(next[0].id).not.toBe(previous.id);
    expect((await query('SELECT * FROM live_analyses WHERE id=$1',[previous.id]))[0]).toEqual(before);
    expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[period]))[0]).toEqual({spent_yen:0,reserved_yen:6000});
    expect(await reserveLive(owner,input)).toEqual({id:previous.id,created:false});
  });
  it('still enforces the monthly cap against a finished result whose billing reservation is retained',async()=>{
    vi.stubEnv('LIVE_MONTHLY_API_BUDGET_YEN','3000');
    const input={...request('BILLING_CAP'),scopeMode:'available_likes' as const},previous=await reserveLive(owner,input);
    await query("UPDATE live_analyses SET status='manual_check_required',report=$2 WHERE id=$1",[previous.id,JSON.stringify({source:'server-analysis',analysisFinished:true,billingPending:true})]);
    await expect(reserveLive(owner,{...input,requestKey:randomUUID()})).rejects.toThrow('MONTHLY_BUDGET_LIMIT');
    expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[period]))[0]).toEqual({spent_yen:0,reserved_yen:3000});
    expect(await ownedLive(owner)).toHaveLength(1);
  });
  it.each([null,{source:'server-analysis',analysisFinished:false,billingPending:true},{source:'server-analysis',analysisFinished:true},{source:'server-analysis',analysisFinished:'true',billingPending:true}])('never replaces an unfinished or unverified manual-check analysis: %j',async report=>{
    vi.stubEnv('LIVE_MONTHLY_API_BUDGET_YEN','6000');
    const input={...request('MANUAL_CHECK'),scopeMode:'available_likes' as const},previous=await reserveLive(owner,input);
    await query("UPDATE live_analyses SET status='manual_check_required',report=$2 WHERE id=$1",[previous.id,report===null?null:JSON.stringify(report)]);
    expect(await reserveLive(owner,{...input,requestKey:randomUUID()})).toEqual({id:previous.id,created:false});
    expect((await query('SELECT reserved_yen FROM live_budget_months WHERE period=$1',[period]))[0].reserved_yen).toBe(3000);
  });
  it('preserves the legacy 600 yen cap to admit the next reservation while keeping prior spend and the per-run cap',async()=>{
    const deployed=JSON.parse(readFileSync('wrangler.json','utf8'));
    vi.stubEnv('LIVE_MONTHLY_API_BUDGET_YEN','600');
    await query('UPDATE live_budget_months SET spent_yen=20 WHERE period=$1',[period]);
    expect(await canReserveLive()).toBe(true);
    const results=await Promise.allSettled([reserveLive(owner,request('NEXT_A')),reserveLive(owner,request('NEXT_B'))]);
    const admitted=results.filter(r=>r.status==='fulfilled');
    expect(admitted).toHaveLength(1);
    const ledger=(await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[period]))[0];
    expect(ledger).toEqual({spent_yen:20,reserved_yen:300});expect(await canReserveLive()).toBe(false);
    const record=(await ownedLive(owner,(admitted[0] as PromiseFulfilledResult<{id:string}>).value.id))[0];
    expect(record.ceiling_yen).toBe(300);
  });
  it('admits expanded 3000 yen reservations atomically under the approved 15000 yen monthly cap without resetting spend',async()=>{
    const deployed=JSON.parse(readFileSync('wrangler.json','utf8'));
    expect(deployed.vars.LIVE_MONTHLY_API_BUDGET_YEN).toBe('15000');vi.stubEnv('LIVE_MONTHLY_API_BUDGET_YEN',deployed.vars.LIVE_MONTHLY_API_BUDGET_YEN);
    await query('UPDATE live_budget_months SET spent_yen=20 WHERE period=$1',[period]);
    const requests=Array.from({length:6},(_,i)=>({...request(`EXPANDED_${i}`),scopeMode:'available_likes' as const}));
    const results=await Promise.allSettled(requests.map(r=>reserveLive(owner,r)));
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(4);
    expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[period]))[0]).toEqual({spent_yen:20,reserved_yen:12000});
    expect(await canReserveLive(3000)).toBe(false);
    const index=results.findIndex(r=>r.status==='fulfilled');const first=await reserveLive(owner,requests[index]);
    expect(first.created).toBe(false);expect((await ownedLive(owner,first.id))[0].ceiling_yen).toBe(3000);
  });
  it('blocks expanded admission until the targeted migration succeeds, preserving legacy analyses and ledger balances',async()=>{
    vi.stubEnv('LIVE_MONTHLY_API_BUDGET_YEN','15000');
    const legacy=await reserveLive(owner,request('MIGRATION_LEGACY'));
    try{
      await query('ALTER TABLE live_analyses DROP CONSTRAINT live_analyses_ceiling_yen_check');
      await query('ALTER TABLE live_analyses ADD CONSTRAINT live_analyses_ceiling_yen_check CHECK(ceiling_yen BETWEEN 1 AND 300)');
      expect(await expandedBudgetReady()).toBe(false);
      await expect(reserveLive(owner,{...request('MIGRATION_EXPANDED'),scopeMode:'available_likes'})).rejects.toThrow('EXPANDED_SETUP_REQUIRED');
      expect((await query('SELECT reserved_yen FROM live_budget_months WHERE period=$1',[period]))[0].reserved_yen).toBe(300);
      const sql=readFileSync('db/migrations/20261130_expand_live_ceiling.sql','utf8');
      await query(sql);expect(await expandedBudgetReady()).toBe(true);
      expect((await ownedLive(owner,legacy.id))[0].ceiling_yen).toBe(300);
    }finally{await query(readFileSync('db/migrations/20261130_expand_live_ceiling.sql','utf8'));}
  });
  it('reports insufficient capacity before starting, without reserving or changing balances',async()=>{
    expect(await canReserveLive()).toBe(true);
    await query('UPDATE live_budget_months SET spent_yen=20 WHERE period=$1',[period]);
    expect(await canReserveLive()).toBe(false);
    expect((await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[period]))[0]).toEqual({spent_yen:20,reserved_yen:0});
    await query('UPDATE live_budget_months SET spent_yen=0,reserved_yen=300 WHERE period=$1',[period]);
    expect(await canReserveLive()).toBe(false);
  });
  it('atomically admits only one competing reservation, never double-charges duplicate requests, and enforces ownership',async()=>{
    const a=request('A'),b=request('B');
    const results=await Promise.allSettled([reserveLive(owner,a),reserveLive(owner,b)]);
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
    const winner=results[0].status==='fulfilled'?a:b;
    const first=await reserveLive(owner,winner),again=await reserveLive(owner,winner);
    expect(again.id).toBe(first.id);expect(again.created).toBe(false);
    const samePost=await reserveLive(owner,{...winner,url:winner.url+'?bqrl=fixture_share&igsh=fixture_share',requestKey:randomUUID()});expect(samePost.id).toBe(first.id);expect(samePost.created).toBe(false);
    expect((await ownedLive(owner,first.id))[0].url).toBe(winner.url);
    expect(await ownedLive('unrelated@example.test',first.id)).toEqual([]);
    const ledger=(await query('SELECT * FROM live_budget_months WHERE period=$1',[period]))[0];expect(ledger.reserved_yen).toBe(300);
    await settleLive(first.id,0.1,{test:true});await settleLive(first.id,0.1,{test:true});
    const settled=(await query('SELECT * FROM live_budget_months WHERE period=$1',[period]))[0];expect(settled.spent_yen).toBe(30);expect(settled.reserved_yen).toBe(0);
  });
  it('never retries an ambiguous paid call and retains its reserved budget',async()=>{
    const {id}=await reserveLive(owner,request('C'));
    const provider=vi.fn().mockRejectedValue(Error('network disconnected'));
    await expect(paidOnce(id,'acquire',provider)).rejects.toThrow();
    await expect(paidOnce(id,'acquire',provider)).rejects.toThrow('PAID_OPERATION_UNCONFIRMED');
    expect(provider).toHaveBeenCalledTimes(1);
    const ledger=(await query('SELECT * FROM live_budget_months WHERE period=$1',[period]))[0];expect(ledger.reserved_yen).toBe(300);
  });
});
afterAll(()=>db.end());
