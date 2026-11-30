import {afterAll,afterEach,describe,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {query,db} from '../src/server/db';
const external=vi.hoisted(()=>({probe:vi.fn(),ai:vi.fn()}));
vi.mock('../scripts/lib/instagram-probe.mjs',async original=>({...await original<any>(),executeProbe:external.probe}));
vi.mock('openai',()=>({default:class{chat={completions:{create:external.ai}};}}));
import {reserveLive} from '../src/server/live/budget';
import {runLiveStage} from '../src/server/live/pipeline';
import {liveView} from '../src/server/live/view';
import {ICE_CAMPAIGN_BRIEF} from '../src/domain/live-campaign';
afterEach(()=>vi.unstubAllEnvs());
describe.skipIf(process.env.RUN_DB_TESTS!=='true')('expanded acquisition with isolated fake services',()=>{
 it('finishes 1000 likers and 20 commenters with bounded profile batches, grounded demographics, no private text and one settlement',async()=>{
  for(const[k,v]of Object.entries({DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'15000',APIFY_TOKEN:'fixture-only',OPENAI_API_KEY:'fixture-only',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(k,v);
  const owner=`expanded-${randomUUID()}@example.test`,url='https://www.instagram.com/p/FIXTURE_ONLY/',requestKey=randomUUID();
  const period=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
  const previous=(await query('SELECT * FROM live_budget_months WHERE period=$1',[period]))[0];
  const input={url,requestKey,scopeMode:'available_likes' as const,campaignBrief:ICE_CAMPAIGN_BRIEF};
  const {id}=await reserveLive(owner,input);const batchSizes:number[]=[];
  external.probe.mockImplementation(async(_client,plan,journal,save,onItems)=>{
   for(const step of plan.steps){let items:any[],summary:any,costUsd:number;
    if(step.key==='post'){items=[{ownerUsername:'fixture_owner',ownerId:'1'}];summary={postRecords:1,displayedLikes:12000,displayedComments:93};costUsd=0.005;}
    else if(step.key==='comments'){items=Array.from({length:20},(_,i)=>({ownerUsername:`comment_${i}`,ownerId:String(i+10),text:'fixture'}));summary={commentRecords:20,uniqueCommenters:20};costUsd=0.01;}
    else if(step.key==='likes'){expect(step.limit).toBe(1000);expect(step.cap).toBe(1.32);items=Array.from({length:1000},(_,i)=>({username:`like_${i}`,userId:String(i+100)}));summary={likerRecords:1000};costUsd=1.3015;}
    else{batchSizes.push(step.input.usernames.length);expect(step.input.usernames.length).toBeLessThanOrEqual(500);costUsd=step.input.usernames.length*0.0026;expect(step.cap).toBeGreaterThanOrEqual(costUsd-1e-9);summary={};items=step.input.usernames.map((username:string)=>({username,private:username!=='comment_0',biography:username==='comment_0'?'女性。25歳。アイススケートが好きです。':'PRIVATE_TEXT_MUST_NOT_BE_RETAINED',latestPosts:[]}));}
    await onItems(step.key,items);journal.runs.push({key:step.key,actor:step.actor,status:'verified',cleanup:'deleted',costUsd,summary});await save();
   }journal.status='completed';await save();
  });
  const unknown={value:'不明',confidence:0,reason:'明示なし',evidence:[]};
  external.ai.mockImplementation(async request=>{
   expect(request.max_completion_tokens).toBe(1600);const payload=JSON.parse(request.messages[1].content);
   expect(payload.username).toBe('comment_0');expect(JSON.stringify(payload)).not.toContain('PRIVATE_TEXT');
   return {usage:{prompt_tokens:500,completion_tokens:400},choices:[{finish_reason:'stop',message:{content:JSON.stringify({person:{username:'comment_0',status:'analyzed',gender:{value:'女性',confidence:0.9,reason:'本人記述',evidence:['女性']},age:{value:'20代',confidence:0.9,reason:'本人記述',evidence:['25歳']},interests:[{value:'アイススケート',confidence:0.9,reason:'本人記述',evidence:['アイススケートが好きです']}],description:''},findings:payload.criteria.map((c:any)=>({criterionId:c.id,status:c.id==='c2'?'unknown':'match',evidence:c.id==='c2'?[]:[{sourceIndex:0,quote:'アイススケートが好きです'}]}))})}}]};
  });
  try{
   await runLiveStage(id,'acquire');await runLiveStage(id,'acquire');await runLiveStage(id,'profiles');
   const checkpoint=(await query('SELECT checkpoint FROM live_analyses WHERE id=$1',[id]))[0].checkpoint;
   expect(checkpoint.names).toHaveLength(1020);expect(batchSizes).toEqual([500,500,20]);expect(JSON.stringify(checkpoint.profileInputs)).not.toContain('PRIVATE_TEXT');
   for(let index=0;index<1020;index++)await runLiveStage(id,index);
   await runLiveStage(id,0);await expect(runLiveStage(id,1020)).rejects.toThrow('INVALID_ANALYSIS_INDEX');
   await runLiveStage(id,'finish');await runLiveStage(id,'finish');
   const row=(await query('SELECT * FROM live_analyses WHERE id=$1',[id]))[0],result=liveView(row).report!;
   expect(row.status).toBe('completed');expect(row.ceiling_yen).toBe(3000);expect(row.actual_yen).toBeLessThan(3000);expect(row.checkpoint).toEqual({});
   expect(result.analyzedPeople).toBe(1020);expect(result.engagement).toMatchObject({likerLimit:1000,identifiedLikers:1000,commentPeople:20,bothPeople:0});
   expect(result.gender).toEqual({女性:1,不明:1019});expect(result.age).toEqual({'20代':1,不明:1019});
   expect(result.campaign?.criteria.map(c=>c.matched)).toEqual([1,0,0]);expect(result.cohorts?.likes.gender).toEqual({不明:1000});
   expect(external.probe).toHaveBeenCalledTimes(2);expect(external.ai).toHaveBeenCalledTimes(1);expect((await reserveLive(owner,input)).created).toBe(false);
   expect(JSON.stringify(result)).not.toMatch(/PRIVATE_TEXT|comment_0|sourceIndex|"evidence"/);
  }finally{
   await query('DELETE FROM live_analyses WHERE id=$1',[id]);
   if(previous)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[period,previous.spent_yen,previous.reserved_yen]);else await query('DELETE FROM live_budget_months WHERE period=$1',[period]);
  }
 },120000);
});
afterAll(()=>db.end());
