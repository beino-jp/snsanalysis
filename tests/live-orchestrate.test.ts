import {expect,it,vi} from 'vitest';
import {orchestrateLive,cachedExecutionMode} from '../src/server/live/orchestrate';
import {profileBatchCount,profileBatchCap} from '../src/server/live/profile-plan';
it('uses one liker-only replacement stage and the existing bounded profile/AI sequence',async()=>{
 const names:string[]=[],stages:any[]=[],step={async do<T>(name:string,options:any,fn:()=>Promise<T>){names.push(name);expect(options.retries.limit).toBe(0);return fn();}};
 await orchestrateLive(step,true,async stage=>{stages.push(stage);},async()=>1020,'acquire-likes-retry');
 expect(stages[0]).toBe('acquire-likes-retry');expect(stages).not.toContain('acquire');expect(names.filter(n=>n==='live-acquire-likes-retry')).toHaveLength(1);expect(names.length).toBeLessThan(1024);
 expect(stages.filter(s=>typeof s==='number')).toHaveLength(1020);expect(stages.at(-1)).toBe('finish');
});
it('keeps 1009 people in small durable profile batches and independent paid AI intents within the Free Workflow step limit',async()=>{
 const names:string[]=[],outputs:any[]=[],stages:any[]=[];
 const step={async do<T>(name:string,_options:any,fn:()=>Promise<T>){names.push(name);const output=await fn();outputs.push(output);return output;}};
 expect(await orchestrateLive(step,true,async stage=>{stages.push(stage);},async()=>1009)).toEqual({status:'completed'});
 expect(names).toHaveLength(561);expect(names.length).toBeLessThanOrEqual(1024);
 expect(stages.filter(s=>typeof s==='string'&&s.startsWith('profile-batch-'))).toHaveLength(51);
 expect(stages.filter(s=>typeof s==='number')).toEqual(Array.from({length:1009},(_,i)=>i));
 expect(stages.indexOf('profile-finish')).toBeLessThan(stages.indexOf(0));expect(stages).not.toContain('profiles');
 expect(outputs.every(value=>value===1009||JSON.stringify(value)==='{"saved":true}')).toBe(true);
 expect(profileBatchCount(1020)).toBe(51);expect(profileBatchCap(1020)).toBeLessThanOrEqual(2.66);
});
it('stops before another profile start or any AI after a batch fails',async()=>{
 const run=vi.fn(async(stage:any)=>{if(stage==='profile-batch-1')throw Error('fixture-failure');});
 const step={async do<T>(_name:string,_options:any,fn:()=>Promise<T>){return fn();}};
 await expect(orchestrateLive(step,true,run,async()=>1009)).rejects.toThrow('WORKFLOW_STEP_FAILED');
 expect(run.mock.calls.map(([stage])=>stage)).toEqual(['acquire','profile-setup','profile-batch-0','profile-batch-1']);
});
it('retains the paid-unit order for older contracts while grouping two people per durable step',async()=>{
 const names:string[]=[],run=vi.fn(async(_stage:any)=>{}),step={async do<T>(name:string,_options:any,fn:()=>Promise<T>){names.push(name);return fn();}};
 await orchestrateLive(step,false,run,async()=>2);
 expect(run.mock.calls.map(args=>args[0])).toEqual(['acquire','profiles',0,1,'finish']);
 expect(names).toEqual(['live-acquire','live-profiles','live-audience-count','live-audience-0','live-finish']);
});

it('replays the original mode after completion clears the database checkpoint, without executing a second set of steps',async()=>{
 const cache=new Map<string,unknown>(),keys:string[]=[],run=vi.fn(async(_stage:any)=>{}),read=vi.fn(async()=>true);
 const step={async do<T>(name:string,_options:any,fn:()=>Promise<T>):Promise<T>{if(cache.has(name))return cache.get(name) as T;keys.push(name);const value=await fn();cache.set(name,value);return value;}};
 await orchestrateLive(step,await cachedExecutionMode(step,read),run,async()=>1020);
 expect(keys).toHaveLength(567);expect(new Set(keys).size).toBe(567);const calls=run.mock.calls.length;
 read.mockResolvedValue(false); // The completed row has checkpoint={}; its persisted Workflow mode wins.
 await orchestrateLive(step,await cachedExecutionMode(step,read),run,async()=>{throw Error('NO_SECOND_READ');});
 expect(read).toHaveBeenCalledTimes(1);expect(run.mock.calls).toHaveLength(calls);expect(keys).toHaveLength(567);
});
