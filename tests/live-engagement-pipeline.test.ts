import {afterAll,afterEach,describe,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {query,db} from '../src/server/db';
const external=vi.hoisted(()=>({probe:vi.fn(),ai:vi.fn()}));
vi.mock('../scripts/lib/instagram-probe.mjs',async original=>({...await original<any>(),executeProbe:external.probe}));
vi.mock('openai',()=>({default:class {chat={completions:{create:external.ai}};}}));
import {reserveLive} from '../src/server/live/budget';
import {runLiveStage} from '../src/server/live/pipeline';
import {liveView} from '../src/server/live/view';
afterEach(()=>vi.unstubAllEnvs());
describe.skipIf(process.env.RUN_DB_TESTS!=='true')('engagement pipeline with isolated fake providers',()=>{
 it.each(['overlap','forty','empty'] as const)('settles %s once with source membership, bounded profiles and no repeated paid starts',async mode=>{
  for(const[key,value]of Object.entries({DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'6000',APIFY_TOKEN:'fixture-only',OPENAI_API_KEY:'fixture-only',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(key,value);
  external.probe.mockReset();external.ai.mockReset();
  const owner=`engagement-${randomUUID()}@example.test`,url='https://www.instagram.com/p/FIXTURE_ONLY/',requestKey=randomUUID();
  const period=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
  const previous=(await query('SELECT * FROM live_budget_months WHERE period=$1',[period]))[0];
  const {id}=await reserveLive(owner,{url,requestKey,confirmed:true,scopeMode:'comments_and_likes'});
  const profiles:string[][]=[];
  external.probe.mockImplementation(async(_client,plan,journal,save,onItems)=>{
   for(const step of plan.steps){
    if(step.key==='post'){
     await onItems('post',[{ownerUsername:'PostOwner',ownerId:'1'}]);
     journal.runs.push({key:'post',actor:step.actor,status:'verified',cleanup:'deleted',costUsd:0.005,summary:{postRecords:1,displayedLikes:100,displayedComments:50}});
    }else if(step.key==='comments'){
     const items=mode==='forty'?Array.from({length:20},(_,i)=>({ownerUsername:`comment_${i}`,ownerId:String(i+10),text:'fixture'})):[{ownerUsername:'POSTOWNER',ownerId:'1',text:'own'},{ownerUsername:'Both',ownerId:'2',text:'fixture'},{ownerUsername:'CommentOnly',ownerId:'3',text:'fixture'}];
     await onItems('comments',items);journal.runs.push({key:'comments',actor:step.actor,status:'verified',cleanup:'deleted',costUsd:0.01,summary:{commentRecords:items.length,uniqueCommenters:items.length}});
    }else if(step.key==='likes'){
     const items=mode==='forty'?Array.from({length:20},(_,i)=>({username:`like_${i}`,userId:String(i+50)})):mode==='empty'?[]:[{username:'PostOwner',userId:'1'},{username:'BOTH',userId:'2'},{username:'LikeOnly',userId:'4'},{username:null,userId:'5'}];
     await onItems('likes',items);journal.runs.push({key:'likes',actor:step.actor,status:'verified',cleanup:'deleted',costUsd:0.005,summary:{likerRecords:items.length}});
    }else{
     expect(step.input.usernames.length).toBeLessThanOrEqual(40);expect(step.cap).toBe(0.12);profiles.push([...step.input.usernames]);
     await onItems('profiles',step.input.usernames.map((username:string)=>({username,private:true,biography:'',latestPosts:[{caption:'Never send private text to AI'}]})));
     journal.runs.push({key:'profiles',status:'verified',cleanup:'deleted',costUsd:0.0026*step.input.usernames.length});
    }
    await save();
   }
   journal.status='completed';await save();
  });
  const unknown={value:'不明',confidence:0,reason:'明示なし',evidence:[]};
  external.ai.mockImplementation(async request=>{
   expect(JSON.stringify(request.messages)).not.toContain('Never send private text');
   const payload=JSON.parse(request.messages[1].content);
   return {usage:{prompt_tokens:50,completion_tokens:50},choices:[{finish_reason:'stop',message:{content:JSON.stringify({username:payload.username,status:'analyzed',gender:unknown,age:unknown,interests:[],description:''})}}]};
  });
  try{
   await expect(reserveLive(owner,{url,requestKey,confirmed:true,scopeMode:'comments'})).rejects.toThrow('REQUEST_KEY_CONFLICT');
   await expect(reserveLive(owner,{url,requestKey:randomUUID(),confirmed:true,scopeMode:'comments'})).rejects.toThrow('ANALYSIS_SCOPE_CONFLICT');
   await runLiveStage(id,'acquire');await runLiveStage(id,'acquire');
   await runLiveStage(id,'profiles');for(let i=0;i<40;i++)await runLiveStage(id,i);
   await runLiveStage(id,'finish');await runLiveStage(id,'finish');
   const row=(await query('SELECT * FROM live_analyses WHERE id=$1',[id]))[0],view=liveView(row),report=view.report!;
   expect(row.status).toBe('completed');expect(row.checkpoint).toEqual({});expect(external.probe).toHaveBeenCalledTimes(2);expect(external.ai).toHaveBeenCalledTimes(mode==='forty'?20:2);
   expect(report.analyzedPeople).toBe(mode==='forty'?40:mode==='empty'?2:3);expect(profiles[0]).toHaveLength(report.analyzedPeople);
   if(mode==='overlap'){expect(report.engagement).toMatchObject({likerRecords:4,identifiedLikers:2,commentPeople:2,bothPeople:1,unidentifiedLikers:1});expect(profiles[0].filter(name=>name==='both')).toHaveLength(1);}
   if(mode==='empty')expect(report.engagement?.likersStatus).toBe('empty_or_unavailable');
   if(mode==='forty'){expect(report.cohorts?.likes.analyzedPeople).toBe(20);expect(report.cohorts?.comments.analyzedPeople).toBe(20);}
   expect(JSON.stringify(view)).not.toMatch(/Never send|"username"|"userId"|"engagements"/);
   expect((await reserveLive(owner,{url,requestKey,confirmed:true,scopeMode:'comments_and_likes'})).created).toBe(false);
  }finally{
   await query('DELETE FROM live_analyses WHERE id=$1',[id]);
   if(previous)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[period,previous.spent_yen,previous.reserved_yen]);
   else await query('DELETE FROM live_budget_months WHERE period=$1',[period]);
  }
 });
});
afterAll(()=>db.end());
