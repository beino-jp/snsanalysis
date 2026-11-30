import {expect,it} from 'vitest';
import {continuationPlan} from '../src/server/live/continuation';
import {stoppedBoundaryFixture} from './fixtures/analysis-boundary';
import {remainingRange} from '../src/server/live/workflow-count';
import {orchestrateRemaining,orchestrateLive} from '../src/server/live/orchestrate';
import {WorkflowStepFailure} from '../src/server/live/workflow-failure';
it('matches the 523-completed clean boundary without inventing an unfinished paid request or repeating acquisition',()=>{
 const {row,operations}=stoppedBoundaryFixture(),plan=continuationPlan(row,operations);
 expect(plan).toMatchObject({kind:'remaining',index:523,completedPeople:523,savedProfiles:959,people:1009,ceilingYen:3000,unconfirmedCostCeilingUsd:1.3});expect(plan.estimatedYen).toBeLessThan(3000);
});
it.each(['pending','started-next','later-numeric','missing-completed','unknown-cost','duplicate-profile','lost-source-dispatch','already-requested','lost-prior-cost'])('blocks %s before any provider call',mode=>{
 const {row,operations}=stoppedBoundaryFixture(),cp=row.checkpoint;
 if(mode==='pending')cp.pendingResponse={operation:'campaign_person',content:'{}'};
 if(mode==='started-next')operations.push({key:'523',state:'started'});
 if(mode==='later-numeric')operations.push({key:'700',state:'completed'});
 if(mode==='missing-completed')operations.pop();
 if(mode==='unknown-cost')delete cp.aiCostUsd;
 if(mode==='duplicate-profile')cp.profileInputs[1]=cp.profileInputs[0];
 if(mode==='lost-source-dispatch')cp.aiContinuation.dispatch='unknown';
 if(mode==='already-requested')cp.analysisContinuation={index:523,dispatch:'unknown'};
 if(mode==='lost-prior-cost')cp.aiContinuation.priorResponse.costAccounted=false;
 expect(()=>continuationPlan(row,operations)).toThrow('CONTINUATION_UNAVAILABLE');
});
it('executes only the remaining 486 people with one person per step and small persisted outputs',async()=>{
 const stages:any[]=[],keys:string[]=[],step={async do<T>(name:string,_options:any,fn:()=>Promise<T>){keys.push(name);return fn();}};
 await orchestrateRemaining(step,async stage=>{stages.push(stage);},{startIndex:523,people:1009});
 expect(stages).toEqual([...Array.from({length:486},(_,i)=>i+523),'finish']);expect(keys).toHaveLength(487);expect(keys).not.toContain('live-acquire');
 const maximum:string[]=[];await orchestrateRemaining({async do<T>(name:string,_o:any,fn:()=>Promise<T>){maximum.push(name);return fn();}},async()=>{},{startIndex:0,people:1020});expect(maximum.length+1).toBeLessThanOrEqual(1024);
});
it('retains the actual CPU limit error when step.do fails outside its callback, as in the observed boundary',async()=>{
 const completed:number[]=[],run=async(stage:any)=>{if(typeof stage==='number')completed.push(stage);};
 const step={async do<T>(name:string,_options:any,fn:()=>Promise<T>){if(name==='live-audience-522'){await run(522);throw Error('Worker exceeded CPU time limit.');}return fn();}};
 let error:any;try{await orchestrateLive(step,true,run,async()=>1009);}catch(e){error=e;}
 expect(completed).toEqual(Array.from({length:523},(_,i)=>i));expect(completed).not.toContain(523);expect(error).toBeInstanceOf(WorkflowStepFailure);expect(error).toMatchObject({reason:'WORKFLOW_CPU_LIMIT',step:'live-audience-522'});
});
it('uses the retained range only when the queued continuation and completed prefix agree',()=>{
 const {row}=stoppedBoundaryFixture();row.status='queued';row.checkpoint.analysisContinuation={index:523,dispatch:'requested'};
 expect(remainingRange(row,523)).toEqual({startIndex:523,people:1009});expect(()=>remainingRange(row,522)).toThrow('WORKFLOW_RANGE_INVALID');
 row.checkpoint.audience.people.pop();expect(()=>remainingRange(row,523)).toThrow('WORKFLOW_RANGE_INVALID');
});
