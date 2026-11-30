import {afterEach,expect,it,vi} from 'vitest';
import {personAi} from '../src/server/live/person-ai';
import {personPrompt} from '../src/server/live/person-prompt';
import {liveFailureReason} from '../src/server/live/failure';
import {providerFailure} from '../src/server/live/provider-failure';
import {savedIceAssessment} from '../src/domain/live-campaign';
const reply=()=>({person:{gender:{value:'不明',confidence:0,quote:null},age:{value:'不明',confidence:0,quote:null},interests:[{value:'旅行',confidence:.9,quote:'旅行が好きです'}]},findings:savedIceAssessment([]).criteria.map(c=>({criterionId:c.id,status:'unknown',sourceIndex:null,quote:null}))});
function fixture(){
 vi.stubEnv('OPENAI_API_KEY','fixture-only');vi.stubEnv('OPENAI_BASE_URL','https://openai-wire.invalid/v1');
 const state:any={scopeMode:'available_likes',startedAt:'2026-11-30T00:00:00Z',names:['fixture'],profileInputs:[{username:'fixture',private:false,biography:'旅行が好きです。',latestPosts:[]}],campaign:savedIceAssessment([]),runs:[],profileJournal:{runs:[]},aiCostUsd:0};
 const writes:any[]=[];return {state,writes,index:0,inputLimit:5000,ceilingYen:3000,prompt:personPrompt(state,'fixture'),save:async()=>{writes.push(structuredClone(state));},intent:async(_key:string,fn:()=>Promise<void>)=>fn()};
}
function body(content=JSON.stringify(reply()),finish='stop',tokens=400){return {id:'chatcmpl_fixture',object:'chat.completion',created:1,model:'gpt-4.1-mini',choices:[{index:0,finish_reason:finish,message:{role:'assistant',content,refusal:null},logprobs:null}],usage:{prompt_tokens:500,completion_tokens:tokens,total_tokens:500+tokens}};}
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it('sends compact strict JSON through the real SDK and uses exactly one larger known-cost retry over mocked HTTP',async()=>{
 const options=fixture(),requests:any[]=[];
 const fetcher=vi.fn(async(input:any,init:any)=>{
  expect(String(input)).toBe('https://openai-wire.invalid/v1/chat/completions');const request=JSON.parse(init.body);requests.push(request);
  expect(request.response_format.type).toBe('json_schema');expect(request.response_format.json_schema.strict).toBe(true);expect(request.response_format.json_schema.schema.additionalProperties).toBe(false);expect(request.model).toBe('gpt-4.1-mini');expect(request.store).toBe(false);
  return Response.json(requests.length===1?body('{"person":','length',1600):body(),{headers:{'x-request-id':'req_fixture'}});
 });vi.stubGlobal('fetch',fetcher);
 expect((await personAi(options)).person.interests[0].value).toBe('旅行');expect(requests.map(r=>r.max_completion_tokens)).toEqual([1600,3200]);expect(fetcher).toHaveBeenCalledTimes(2);expect(options.state.aiCostUsd).toBeCloseTo((1000*.4+2000*1.6)/1e6);
});
it.each([400,401,429,500])('preserves HTTP %s diagnostics from the real SDK without automatic requests or body disclosure',async status=>{
 const options=fixture(),fetcher=vi.fn(async()=>Response.json({error:{message:'PRIVATE_BODY',type:'invalid_request_error',code:'invalid_json_schema',param:'response_format'}},{status,headers:{'x-request-id':'req_fixture'}}));vi.stubGlobal('fetch',fetcher);
 let failure:unknown;try{await personAi(options);}catch(error){failure=error;}
 expect(failure).toBeDefined();expect(fetcher).toHaveBeenCalledTimes(1);expect(liveFailureReason(failure)).toBe(`PROVIDER_HTTP_${status}`);expect(providerFailure(failure)).toMatchObject({service:'openai',status,code:'invalid_json_schema',requestId:'req_fixture'});expect(JSON.stringify(options.state)).not.toContain('PRIVATE_BODY');expect(options.state.aiCostUsd).toBe(0);
});
it('does not write raw NUL from a real SDK HTTP response into retained checkpoint data',async()=>{
 const options=fixture(),fetcher=vi.fn().mockResolvedValueOnce(Response.json(body('\u0000'))).mockResolvedValueOnce(Response.json(body()));vi.stubGlobal('fetch',fetcher);
 expect((await personAi(options)).person.interests[0].value).toBe('旅行');expect(fetcher).toHaveBeenCalledTimes(2);expect(options.writes[0].pendingResponse).toMatchObject({content:null,contentInvalid:true});expect(JSON.stringify(options.writes)).not.toContain('\\u0000');
});
