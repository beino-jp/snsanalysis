import {afterAll,afterEach,describe,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {query,db} from '../src/server/db';
const calls=vi.hoisted(()=>({probe:vi.fn(),ai:vi.fn()}));
vi.mock('../scripts/lib/instagram-probe.mjs',async original=>({...await original<any>(),executeProbe:calls.probe}));
vi.mock('openai',()=>({default:class{chat={completions:{create:calls.ai}};}}));
import {reserveLive,ownedLive} from '../src/server/live/budget';
import {runLiveStage} from '../src/server/live/pipeline';
import {liveView} from '../src/server/live/view';
import {ICE_CAMPAIGN_BRIEF} from '../src/domain/live-campaign';
afterEach(()=>vi.unstubAllEnvs());
describe.skipIf(process.env.RUN_DB_TESTS!=='true')('campaign pipeline with fake external services only',()=>{
 it.each(['preset','custom','short','detailed','private_bio','comment_only'])('persists %s requirements, grounds public sources and never replays paid calls',async mode=>{
  for(const[k,v]of Object.entries({DEMO_AUTH:'false',SESSION_SECRET:'local-test-only-32-character-secret',LIVE_ANALYSIS_ENABLED:'true',LIVE_MONTHLY_API_BUDGET_YEN:'6000',APIFY_TOKEN:'fixture-only',OPENAI_API_KEY:'fixture-only',OPENAI_MODEL:'gpt-4.1-mini',OPENAI_INPUT_USD_PER_MILLION:'0.4',OPENAI_OUTPUT_USD_PER_MILLION:'1.6'}))vi.stubEnv(k,v);
  calls.probe.mockReset();calls.ai.mockReset();
  const owner=`campaign-${randomUUID()}@example.test`,url='https://www.instagram.com/p/FIXTURE_ONLY/',requestKey=randomUUID(),brief=mode==='preset'?ICE_CAMPAIGN_BRIEF:mode==='short'?'旅行のPR':mode==='detailed'?'旅行商品のPR。過去90日以内に本人が子どもと国内旅行をした人を確認。出張・海外旅行・旅行先の紹介だけの投稿は除外。':'旅行商品の広告。旅行好きに投稿が届いたかを確認したい。';
  const period=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
  const previous=(await query('SELECT * FROM live_budget_months WHERE period=$1',[period]))[0];
  const {id}=await reserveLive(owner,{url,requestKey,campaignBrief:brief,scopeMode:'comments_and_likes'});
  const plan={criteria:[mode==='detailed'?{id:'c1',label:'最近の親子国内旅行',requirement:'過去90日以内に本人が子どもと国内旅行をした体験。出張・海外旅行・紹介だけの投稿は除外',kind:'experience',withinDays:90}:{id:'c1',label:'旅行への関心',requirement:'旅行を趣味とする公開記述',kind:'interest',withinDays:null}]};
  const unknown={value:'不明',confidence:0,reason:'不足',evidence:[]};
  const content=(value:unknown)=>({usage:{prompt_tokens:100,completion_tokens:200},choices:[{finish_reason:'stop',message:{content:JSON.stringify(value)}}]});
  calls.ai.mockImplementation(async request=>{
   expect(request.store).toBe(false);expect(request.max_completion_tokens).toBe(2400);
   if(request.response_format.json_schema.name==='campaign_plan')return content(plan);
   const payload=JSON.parse(request.messages[1].content);
   if(mode==='detailed')expect(payload.criteria).toEqual(plan.criteria);
   expect(payload.sources).not.toEqual(expect.arrayContaining([expect.objectContaining({text:'PRIVATE_TEXT'})]));
   const quote=mode==='preset'?'アイススケートが好き':mode==='detailed'?'子どもと国内旅行に行った':'旅行が好き',sourceIndex=payload.sources.findIndex((s:any)=>s.text.includes(quote));
   return content({person:{username:payload.username,status:'analyzed',gender:unknown,age:unknown,description:'',interests:[{value:'アイススケート',confidence:0.8,reason:'本人記述',evidence:['アイススケートが好き']}]},findings:payload.criteria.map((c:any)=>({criterionId:c.id,status:sourceIndex>=0?'match':'unknown',evidence:sourceIndex>=0?[{sourceIndex,quote}]:[]}))});
  });
  calls.probe.mockImplementation(async(_client,plan,journal,save,onItems)=>{
   for(const step of plan.steps){
    const key=step.key;let items:any[],summary:any;
    if(key==='post'){items=[{ownerUsername:'owner_fixture',ownerId:'1'}];summary={postRecords:1,displayedLikes:100,displayedComments:10};}
    else if(key==='comments'){items=[{ownerUsername:'public_fixture',text:mode==='comment_only'?'私は30代女性です。旅行が好き':'fixture',timestamp:new Date().toISOString()}];summary={commentRecords:1,uniqueCommenters:1};}
    else if(key==='likes'){items=[{username:'private_fixture',userId:'2'},{username:'public_like',userId:'3'}];summary={likerRecords:2};}
    else{items=[{username:'public_fixture',...(mode==='comment_only'?{unavailable:true}:{}),fullName:'PRIVATE_NAME｜30代女性',biography:'アイススケートが好き',latestPosts:[{caption:mode==='detailed'?'子どもと国内旅行に行った':'旅行が好き',timestamp:mode==='detailed'?new Date(Date.now()-86400000).toISOString():'2026-01-01T00:00:00Z'}]},{username:'private_fixture',private:true,biography:mode==='private_bio'?'旅行が好き。年齢：28歳。性別：女性':'',latestPosts:[{caption:'PRIVATE_TEXT'}]},{username:'public_like',fullName:'PRIVATE_LIKE_NAME｜40代男性',biography:''}];summary={};}
    await onItems(key,items);journal.runs.push({key,actor:step.actor,status:'verified',cleanup:'deleted',costUsd:0.001,summary});await save();
   }
   journal.status='completed';await save();
  });
  try{
   await expect(reserveLive(owner,{url,requestKey,campaignBrief:brief+'別の条件',scopeMode:'comments_and_likes'})).rejects.toThrow('REQUEST_KEY_CONFLICT');
   await runLiveStage(id,'acquire');await runLiveStage(id,'acquire');await runLiveStage(id,'profiles');
   for(let i=0;i<40;i++)await runLiveStage(id,i);
   await runLiveStage(id,'finish');await runLiveStage(id,'finish');
   const row=(await query('SELECT * FROM live_analyses WHERE id=$1',[id]))[0],view=liveView(row);
   expect(row.status).toBe('completed');expect(row.checkpoint).toEqual({});expect(row.report.campaignAssessment.brief).toBe(brief);
   expect((await ownedLive(owner,id))[0].report).not.toHaveProperty('qualityReplay');
   const firstCall=calls.ai.mock.calls.find(([request])=>request.response_format.json_schema.name==='campaign_person')![0],actualInput=JSON.parse(firstCall.messages[1].content);
   expect(row.report.qualityReplay.people.find((p:any)=>p.username===actualInput.username).sources).toEqual(actualInput.sources);
   expect(row.report.qualityReplay.people[0].sources).not.toEqual(expect.arrayContaining([expect.objectContaining({text:'PRIVATE_TEXT'})]));
   if(mode==='comment_only'){expect(row.report.qualityReplay.people[0].sources[0].field).toBe('comment');expect(row.report.textCoverage.withComments).toBe(1);}
   if(mode==='detailed')expect(row.report.campaignAssessment.criteria).toEqual(plan.criteria);
   expect(calls.ai).toHaveBeenCalledTimes(mode==='preset'?2:mode==='private_bio'?4:3);expect(calls.probe).toHaveBeenCalledTimes(2);
   expect(view.report?.campaign?.criteria[0]).toMatchObject(mode==='private_bio'?{matched:2,unknown:1}:{matched:1,unknown:2});
   if(mode==='preset')expect(view.report?.campaign?.criteria[2]).toMatchObject({matched:0,unknown:3});
   expect(view.report?.ai?.calls).toBe(mode==='preset'?2:mode==='private_bio'?4:3);
   expect(view.report?.cohorts?.comments.gender).toEqual({女性:1});expect(view.report?.cohorts?.comments.age).toEqual({'30代':1});
   expect(view.report?.cohorts?.likes.gender).toEqual(mode==='private_bio'?{女性:1,男性:1}:{不明:1,男性:1});expect(view.report?.cohorts?.likes.age).toEqual(mode==='private_bio'?{'20代':1,'40代':1}:{不明:1,'40代':1});
   expect(view.report?.textCoverage).toMatchObject({total:3,private:1,privateWithText:mode==='private_bio'?1:0});
   expect(JSON.stringify(view)).not.toMatch(/public_fixture|public_like|PRIVATE_TEXT|PRIVATE_NAME|PRIVATE_LIKE_NAME|sourceIndex|"evidence"/);
   expect((await reserveLive(owner,{url,requestKey,campaignBrief:brief,scopeMode:'comments_and_likes'})).created).toBe(false);
  }finally{
   await query('DELETE FROM live_analyses WHERE id=$1',[id]);
   if(previous)await query('UPDATE live_budget_months SET spent_yen=$2,reserved_yen=$3 WHERE period=$1',[period,previous.spent_yen,previous.reserved_yen]);else await query('DELETE FROM live_budget_months WHERE period=$1',[period]);
  }
 });
});
afterAll(()=>db.end());
