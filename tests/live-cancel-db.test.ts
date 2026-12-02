import {afterAll,afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {query,db} from '../src/server/db';
import {cancelOwnedLive,checkLiveCancellation,finishCancellation} from '../src/server/live/cancel';
import {settleLive} from '../src/server/live/budget';
import {paidOnce,stopLive} from '../src/server/live/pipeline';

describe.skipIf(process.env.RUN_DB_TESTS!=='true')('live cancellation',()=>{
  const owner='cancel@example.test';
  let id:string,period:string;
  const row=async()=>(await query('SELECT status,actual_yen FROM live_analyses WHERE id=$1',[id]))[0];
  const ledger=async()=>(await query('SELECT reserved_yen,spent_yen FROM live_budget_months WHERE period=$1',[period]))[0];
  beforeEach(async()=>{
    id=randomUUID();period='cancel-'+id;
    await query('INSERT INTO live_budget_months(period,reserved_yen) VALUES($1,300)',[period]);
    await query('INSERT INTO live_analyses(id,period,owner_email,url,request_key,ceiling_yen) VALUES($1,$2,$3,$4,$1,300)',[id,period,owner,'https://www.instagram.com/p/FIXTURE/']);
  });
  afterEach(async()=>{
    await query('DELETE FROM live_analyses WHERE id=$1',[id]);
    await query('DELETE FROM live_budget_months WHERE period=$1',[period]);
  });
  it('only accepts the owner, releases unused funds once and fences late workflow updates',async()=>{
    await expect(cancelOwnedLive('other@example.test',id)).rejects.toThrow('NOT_FOUND');
    await Promise.all([cancelOwnedLive(owner,id),cancelOwnedLive(owner,id)]);
    const provider=vi.fn();
    await expect(paidOnce(id,'acquire',provider)).rejects.toThrow('LIVE_CANCELLED');
    expect(provider).not.toHaveBeenCalled();
    await stopLive(id);await settleLive(id,1,{});
    expect(await row()).toEqual({status:'cancelled',actual_yen:0});
    expect(await ledger()).toEqual({reserved_yen:0,spent_yen:0});
  });
  it('keeps the reservation until an in-flight operation saves usage, then skips its next paid call',async()=>{
    await expect(paidOnce(id,'acquire',async()=>{
      await cancelOwnedLive(owner,id);
      expect((await row()).status).toBe('cancelling');
      expect((await ledger()).reserved_yen).toBe(300);
      await query('UPDATE live_analyses SET checkpoint=$2 WHERE id=$1',[id,{aiCostUsd:0.01}]);
      await checkLiveCancellation(id);
    })).rejects.toThrow('LIVE_CANCELLED');
    expect(await row()).toEqual({status:'cancelled',actual_yen:3});
    expect(await ledger()).toEqual({reserved_yen:0,spent_yen:3});
  });
  it('retains an ambiguous provider charge for reconciliation',async()=>{
    await expect(paidOnce(id,'acquire',async()=>{await cancelOwnedLive(owner,id);throw Error('timeout');})).rejects.toThrow('timeout');
    expect(await finishCancellation(id)).toBe(true);
    expect(await row()).toEqual({status:'cancel_check_required',actual_yen:null});
    await expect(checkLiveCancellation(id)).rejects.toThrow('LIVE_CANCELLED');
    expect((await ledger()).reserved_yen).toBe(300);
  });
});
afterAll(()=>db.end());
