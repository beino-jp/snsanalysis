import {afterEach,expect,it,vi} from 'vitest';
const external=vi.hoisted(()=>({create:vi.fn()}));
vi.mock('openai',()=>({default:class{chat={completions:{create:external.create}};}}));
import {personAi} from '../src/server/live/person-ai';
import {personPrompt} from '../src/server/live/person-prompt';
import {savedIceAssessment} from '../src/domain/live-campaign';
import {groundPerson} from '../src/domain/audience';
import {countTokens} from 'gpt-tokenizer/encoding/o200k_base';
const compactReply=()=>({person:{gender:{value:'女性',confidence:.9,quote:'女性'},age:{value:'20代',confidence:.9,quote:'25歳'},interests:[{value:'アイススケート',confidence:.9,quote:'アイススケートが好きです'}]},findings:savedIceAssessment([]).criteria.map(c=>({criterionId:c.id,status:c.id==='c1'?'match':'unknown',sourceIndex:c.id==='c1'?0:null,quote:c.id==='c1'?'アイススケートが好きです':null}))});
function fixture(){const state:any={scopeMode:'available_likes',startedAt:'2026-11-30T00:00:00Z',names:['fixture'],profileInputs:[{username:'fixture',private:false,biography:'女性。25歳。アイススケートが好きです。',latestPosts:[]}],campaign:savedIceAssessment([]),runs:[],profileJournal:{runs:[]},aiCostUsd:0,aiUsage:{provider:'openai',model:'gpt-4.1-mini',calls:0}};return {state,index:0,inputLimit:5000,ceilingYen:3000,prompt:personPrompt(state,'fixture'),save:vi.fn(async()=>{}),intent:vi.fn(async(_key,fn)=>fn())};}
const response=(finish='stop',content=JSON.stringify(compactReply()),extra:any={})=>({usage:{prompt_tokens:500,completion_tokens:finish==='length'?1600:400},choices:[{finish_reason:finish,message:{content,...extra}}]});
afterEach(()=>{vi.resetAllMocks();});
it('decodes compact fields into grounded demographics and campaign findings without asking AI for repeated explanation prose',async()=>{
 const options=fixture();external.create.mockResolvedValue(response());const raw=await personAi(options);
 expect(groundPerson(raw.person,'fixture',options.prompt.texts,false)).toMatchObject({gender:{value:'女性'},age:{value:'20代'},interests:[{value:'アイススケート'}]});
 expect(Object.keys(external.create.mock.calls[0][0].response_format.json_schema.schema.properties.person.properties)).toEqual(['gender','age','interests']);
 expect(external.create).toHaveBeenCalledTimes(1);expect(options.state.pendingResponse).toMatchObject({finishReason:'stop',costAccounted:true,inputTokens:500,outputTokens:400,outputLimit:1600});
});
it.each(['length','json','schema'])('retries a known-cost %s response once with a 3200 output cap and accounts for both calls',async mode=>{
 const options=fixture();external.create.mockResolvedValueOnce(mode==='length'?response('length','{"person":'):response('stop',mode==='json'?'invalid':'{}')).mockResolvedValueOnce(response());
 const result=await personAi(options);expect(result.person.username).toBe('fixture');expect(external.create.mock.calls.map(c=>c[0].max_completion_tokens)).toEqual([1600,3200]);expect(options.intent.mock.calls[0][0]).toBe('ai-retry-0');expect(options.state.aiUsage.calls).toBe(2);expect(options.state.aiCostUsd).toBeCloseTo((1000*.4+(mode==='length'?2000:800)*1.6)/1e6);expect(options.state.aiRetries).toEqual([0]);
});
it.each(['refusal','filter'])('records %s without trying to bypass it',async mode=>{
 const options=fixture();external.create.mockResolvedValue(response(mode==='filter'?'content_filter':'stop','',mode==='refusal'?{refusal:'cannot assist'}:{}));expect(await personAi(options)).toBeNull();expect(external.create).toHaveBeenCalledTimes(1);expect(options.state.aiIssues).toEqual([{index:0,reason:'refused',attempts:1}]);
});
it('finishes the unit as unknown after two incomplete responses, retaining both charges instead of stopping everyone',async()=>{
 const options=fixture();external.create.mockResolvedValue(response('length','{"person":'));expect(await personAi(options)).toBeNull();expect(external.create).toHaveBeenCalledTimes(2);expect(options.state.aiIssues).toEqual([{index:0,reason:'incomplete',attempts:2}]);
});
it.each(['transport','usage'])('never retries an ambiguous %s failure',async mode=>{
 const options=fixture();external.create.mockImplementation(async()=>{if(mode==='transport')throw Error('fixture timeout');return {...response(),usage:undefined};});await expect(personAi(options)).rejects.toThrow();expect(external.create).toHaveBeenCalledTimes(1);expect(options.intent).not.toHaveBeenCalled();
});
it('refuses a larger retry when retained charges and remaining work exceed the original ceiling',async()=>{
 const options=fixture();options.state.aiCostUsd=10;external.create.mockResolvedValue(response('length','{"person":'));expect(await personAi(options)).toBeNull();expect(external.create).toHaveBeenCalledTimes(1);expect(options.state.aiIssues[0].reason).toBe('retry_budget');
});
it('keeps the 1500-character source allowance and fits a fully populated Japanese compact output inside the larger cap',()=>{
 const options=fixture();options.state.profileInputs[0].biography='女性。25歳。アイススケートが好きです。'.repeat(100);const prompt=personPrompt(options.state,'fixture');expect(prompt.sources[0].text).toHaveLength(1500);
 const finding={value:'趣'.repeat(40),confidence:.999,quote:'記'.repeat(48)},max={person:{gender:{...finding,value:'女性'},age:{...finding,value:'60代以上'},interests:Array(4).fill(finding)},findings:Array.from({length:4},(_,i)=>({criterionId:`c${i+1}`,status:'not_match',sourceIndex:20,quote:'記'.repeat(48)}))};
 const serialized=JSON.stringify(max);expect(countTokens(serialized)).toBeLessThan(1600);expect(serialized).not.toMatch(/reason|description|username|evidence/);
});
it.each(['\u0000','\ud800'])('rejects decoded model text that PostgreSQL cannot save and retries that person only (%j)',bad=>{
 const options=fixture(),invalid=compactReply();invalid.person.interests[0].value='アイス'+bad+'スケート';
 external.create.mockResolvedValueOnce(response('stop',JSON.stringify(invalid))).mockResolvedValueOnce(response());
 return personAi(options).then(result=>{expect(external.create).toHaveBeenCalledTimes(2);expect(result.person.interests[0].value).toBe('アイススケート');});
});
it.each(['\u0000','\ud800'])('never passes raw invalid provider text into a checkpoint write (%j)',async bad=>{
 const options=fixture();options.save.mockImplementation(async()=>{const content=options.state.pendingResponse?.content;if(typeof content==='string'&&(/[\u0000\uD800]/.test(content)))throw Error('DATABASE_TEXT_INVALID');});
 external.create.mockResolvedValueOnce(response('stop',bad)).mockResolvedValueOnce(response());
 expect((await personAi(options)).person.username).toBe('fixture');expect(external.create).toHaveBeenCalledTimes(2);
});
