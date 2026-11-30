import {expect,it} from 'vitest';
import {liveAudienceCount} from '../src/server/live/workflow-count';
it('keeps legacy scope bounded, uses the actual expanded count and fits the 1024-step workflow limit',()=>{
 expect(liveAudienceCount({status:'completed',checkpoint:{}})).toBe(0);
 expect(liveAudienceCount({status:'profiles',checkpoint:{names:Array(34).fill('fixture')}})).toBe(34);
 expect(()=>liveAudienceCount({status:'profiles',checkpoint:{names:Array(41).fill('fixture')}})).toThrow();
 const row={status:'profiles',checkpoint:{scopeMode:'available_likes',names:Array(1020).fill('fixture')}};
 expect(liveAudienceCount(row)).toBe(1020);expect(liveAudienceCount(row)+4).toBe(1024);
 expect(()=>liveAudienceCount({...row,checkpoint:{...row.checkpoint,names:Array(1021).fill('fixture')}})).toThrow();
 expect(()=>liveAudienceCount({status:'profiles',checkpoint:{names:null}})).toThrow();
});
