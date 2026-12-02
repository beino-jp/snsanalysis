import {afterAll,afterEach,describe,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {query,db} from '../src/server/db';
const external=vi.hoisted(()=>({probe:vi.fn(),ai:vi.fn()}));
vi.mock('../scripts/lib/instagram-probe.mjs',async original=>({...await original<any>(),executeProbe:external.probe}));
vi.mock('openai',()=>({default:class{chat={completions:{create:external.ai}};}}));
import {reserveLive,ownedLive} from '../src/server/live/budget';
import {recoverLivePreflight} from '../src/server/live/recovery';
import {recoverablePreflight} from '../src/server/live/recovery-state';
import {recordWorkflowFailure,recordLiveFailure} from '../src/server/live/failure';
import {stopLive,runLiveStage} from '../src/server/live/pipeline';
import {liveView} from '../src/server/live/view';
import {ICE_CAMPAIGN_BRIEF} from '../src/domain/live-campaign';
afterEach(()=>vi.unstubAllEnvs());
describe.skipIf(process.env.RUN_DB_TESTS!=='true')('200-person checks with local DB and fake paid services only',()=>{
 it.each(['maximum','overlap','overflow','recover-plan','recover-ice'])('keeps the 200-person contract, saved comments and reservation for %s',async mode=>{
  for(const[k,v]of Object.entries({DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'15000',APIFY_TOKEN:'fixture-only',OPENAI_API_KEY:'fixture-only',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(k,v);
  external.ai.mockReset();external.probe.mockReset();
  const period=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date()),previous=(await query('SELECT * FROM live_budget_months WHERE period=$1',[period]))[0];
  const owner=`sample-${randomUUID()}@example.test`,input={url:'https://www.instagram.com/p/FIXTURE_ONLY/',requestKey:randomUUID(),scopeMode:'available_likes' as const,sampleSize:200 as const,campaignBrief:mode==='recover-plan'?'旅行が趣味の人との接点を調べたい':ICE_CAMPAIGN_BRIEF};
  const reserved=await Promise.all(Array.from({length:4},()=>reserveLive(owner,input))),id=reserved[0].id;
  expect(new Set(reserved.map(r=>r.id)).size).toBe(1);expect(reserved.filter(r=>r.created)).toHaveLength(1);
  const batches:number[]=[];
  external.probe.mockImplementation(async(_client,plan,journal,save,onItems)=>{
   for(const step of plan.steps){let items:any[],summary:any,costUsd=0.001;
    if(step.key==='post'){items=[{ownerUsername:'poster',ownerId:'1'}];summary={postRecords:1,displayedLikes:6000,displayedComments:100};}
    else if(step.key==='comments'){items=Array.from({length:20},(_,i)=>({ownerUsername:`comment_${i}`,ownerId:String(100+i),text:i===0?'私は25才です。':'素敵な投稿ですね。',timestamp:new Date().toISOString()}));summary={commentRecords:20,uniqueCommenters:20};}
    else if(step.key==='likes'){
     expect(step.limit).toBe(180);expect(step.input.resultsLimit).toBe(180);expect(step.cap).toBe(0.254);
     items=Array.from({length:mode==='overflow'?181:180},(_,i)=>({username:mode==='overlap'&&i<5?`comment_${i}`:`like_${i}`,userId:String(mode==='overlap'&&i<5?100+i:500+i)}));summary={likerRecords:items.length};
    }else{batches.push(step.input.usernames.length);expect(step.input.usernames.length).toBeLessThanOrEqual(20);items=step.input.usernames.map((username:string)=>({username,private:true,biography:username==='comment_0'?'性別：女性':'',latestPosts:[{caption:'PRIVATE_POST'}]}));costUsd=items.length*.0026;summary={};}
    await onItems(step.key,items);journal.runs.push({key:step.key,actor:step.actor,status:'verified',cleanup:'deleted',capUsd:step.cap,costUsd,summary});await save();
   }journal.status='completed';await save();
  });
  external.ai.mockImplementation(async request=>{
   expect(request.store).toBe(false);expect(JSON.stringify(request.messages)).not.toContain('PRIVATE_POST');
   return {usage:{prompt_tokens:100,completion_tokens:50},choices:[{finish_reason:'stop',message:{content:JSON.stringify({person:{gender:{value:'不明',confidence:0,quote:null},age:{value:'不明',confidence:0,quote:null},interests:[]},findings:[]})}}]};
  });
  try{
   await expect(reserveLive(owner,{...input,sampleSize:undefined})).rejects.toThrow('REQUEST_KEY_CONFLICT');
   await expect(reserveLive(owner,{...input,requestKey:randomUUID(),sampleSize:undefined})).rejects.toThrow('ANALYSIS_SCOPE_CONFLICT');
   const before=(await query('SELECT * FROM live_analyses WHERE id=$1',[id]))[0];expect(before.ceiling_yen).toBe(700);expect(before.checkpoint).toMatchObject({sampleSize:200,estimatedYen:610,executionVersion:2});
   if(mode==='recover-plan'||mode==='recover-ice'){
    if(mode==='recover-plan')external.ai.mockResolvedValueOnce({usage:{prompt_tokens:100,completion_tokens:50},choices:[{finish_reason:'stop',message:{content:JSON.stringify({criteria:[{id:'c1',label:'旅行',requirement:'旅行への関心',kind:'interest',withinDays:null}]})}}]});
    external.probe.mockRejectedValueOnce(Error('LIKERS_BUILD_REVIEW_REQUIRED'));
    await expect(runLiveStage(id,'acquire')).rejects.toThrow('LIKERS_BUILD_REVIEW_REQUIRED');
    await recordLiveFailure(id,'acquire',Error('LIKERS_BUILD_REVIEW_REQUIRED'));
    await recordWorkflowFailure(id,Error('LIVE_STAGE_FAILED'));await stopLive(id);
    const stopped=(await query('SELECT * FROM live_analyses WHERE id=$1',[id]))[0],ops=[{key:'acquire',state:'started'}];
    const planCalls=mode==='recover-plan'?1:0;
    expect(stopped.checkpoint.aiUsage.calls).toBe(planCalls);
    expect(recoverablePreflight(stopped,ops)).toBe(true);
    for(const change of [{runs:[{status:'starting'}]},{pendingResponse:{}},{profileInputs:[]},{failure:{...stopped.checkpoint.failure,reason:'PROVIDER_HTTP_502'}},{sampleSize:1000}]){
     expect(recoverablePreflight({...stopped,checkpoint:{...stopped.checkpoint,...change}},ops)).toBe(false);
    }
    const workflow={get:async()=>({status:async()=>({status:'errored'})}),create:vi.fn(async()=>({}))};
    await recoverLivePreflight(owner,id,workflow);
    await expect(recoverLivePreflight(owner,id,workflow)).rejects.toThrow('RECOVERY_ALREADY_REQUESTED');
    expect(workflow.create).toHaveBeenCalledTimes(1);
    await runLiveStage(id,'acquire');await runLiveStage(id,'acquire');
    const resumed=(await query('SELECT * FROM live_analyses WHERE id=$1',[id]))[0];
    expect(resumed.checkpoint).toMatchObject({sampleSize:200,aiUsage:{calls:planCalls},aiCostUsd:stopped.checkpoint.aiCostUsd,campaign:stopped.checkpoint.campaign});
    expect(resumed.checkpoint.names).toHaveLength(200);expect(external.ai).toHaveBeenCalledTimes(planCalls);
    return;
   }
   if(mode==='overflow'){
    await expect(runLiveStage(id,'acquire')).rejects.toThrow('ENGAGEMENT_LIMIT_EXCEEDED');expect(external.ai).not.toHaveBeenCalled();expect(batches).toEqual([]);expect((await query('SELECT actual_yen FROM live_analyses WHERE id=$1',[id]))[0].actual_yen).toBeNull();return;
   }
   await runLiveStage(id,'acquire');await runLiveStage(id,'acquire');await runLiveStage(id,'profile-setup');
   const people=mode==='overlap'?195:200;
   for(let batch=0;batch<Math.ceil(people/20);batch++)await runLiveStage(id,`profile-batch-${batch}`);
   await runLiveStage(id,'profile-finish');
   for(let index=0;index<people;index++)await runLiveStage(id,index);
   await expect(runLiveStage(id,200)).rejects.toThrow('INVALID_ANALYSIS_INDEX');
   await runLiveStage(id,'finish');await runLiveStage(id,'finish');
   const row=(await query('SELECT * FROM live_analyses WHERE id=$1',[id]))[0],view=liveView(row),json=JSON.stringify(view);
   expect(row.status).toBe('completed');expect(row.ceiling_yen).toBe(700);expect(row.actual_yen).toBeLessThanOrEqual(700);expect(row.checkpoint).toEqual({});
   expect(row.report.sampleSize).toBe(200);expect(row.report.qualityReplay.people).toHaveLength(people);
   expect(view.report).toMatchObject({sampleSize:200,analyzedPeople:people,engagement:{likerLimit:180,commentPeople:20,bothPeople:mode==='overlap'?5:0},gender:{女性:1},age:{'20代':1}});
   expect(external.probe).toHaveBeenCalledTimes(11);expect(external.ai).toHaveBeenCalledTimes(20);expect(batches.reduce((a,b)=>a+b,0)).toBe(people);
   expect(json).not.toMatch(/"(?:actualYen|ceilingYen|costUsd)"|PRIVATE_POST|comment_0|qualityReplay/);
   expect((await ownedLive(owner,id))[0].report).not.toHaveProperty('qualityReplay');
   expect((await reserveLive(owner,input)).created).toBe(false);await expect(reserveLive(owner,{...input,sampleSize:undefined})).rejects.toThrow('REQUEST_KEY_CONFLICT');
  }finally{await query('DELETE FROM live_analyses WHERE id=$1',[id]);if(previous)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[period,previous.spent_yen,previous.reserved_yen]);else await query('DELETE FROM live_budget_months WHERE period=$1',[period]);}
 },60000);
});
afterAll(()=>db.end());
