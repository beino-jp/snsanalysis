import {afterEach,expect,it,vi} from 'vitest';
import OpenAI from 'openai';
const f=vi.hoisted(()=>({query:vi.fn()}));
vi.mock('../src/server/db',()=>({query:f.query}));
import {liveFailureReason,reportLiveFailure,recordLiveFailure,failureSnapshot} from '../src/server/live/failure';
afterEach(()=>vi.restoreAllMocks());
it('classifies runtime and provider failures without their response text',()=>{
 expect(liveFailureReason(new TypeError('Protocol "https:" not supported. Expected "http:"'))).toBe('HTTPS_TRANSPORT_UNSUPPORTED');
 expect(liveFailureReason({statusCode:401,message:'private-provider-body'})).toBe('PROVIDER_HTTP_401');
 expect(liveFailureReason({code:'private-token',message:'private-database-url'})).toBe('UNCLASSIFIED');
 for(const code of ['22P02','22P05'])expect(liveFailureReason({code,message:'private-profile-text'})).toBe('DATABASE_TEXT_INVALID');
 expect(failureSnapshot('profile-batch-2','DATABASE_TEXT_INVALID')).toEqual({stage:'profile-batch-2',reason:'DATABASE_TEXT_INVALID'});
});
it('logs only fixed identifiers and validated stage/id values',()=>{
 const logger=vi.spyOn(console,'error').mockImplementation(()=>{});
 reportLiveFailure('private-user','private-token',{message:'private-password',response:{token:'private-provider-key'}});
 expect(logger).toHaveBeenCalledExactlyOnceWith(JSON.stringify({event:'LIVE_FLOW_FAILED',id:'unknown',stage:'unknown',reason:'UNCLASSIFIED'}));
});

it('classifies only fixed Actor errors and timeout codes and stores a sanitized diagnostic without response text',async()=>{
 expect(liveFailureReason(Error('プロフィール出力形式が不正です'))).toBe('PROFILE_OUTPUT_INVALID');
 expect(liveFailureReason({code:'ECONNABORTED',message:'private-provider-body'})).toBe('PROVIDER_REQUEST_TIMEOUT');
 expect(failureSnapshot('private-stage','private-message')).toEqual({stage:'unknown',reason:'UNCLASSIFIED'});
 await recordLiveFailure('fixture-id','profiles',{statusCode:503,message:'private-body',response:{token:'private-token'}});
 expect(f.query.mock.calls.at(-1)?.[0]).toContain('jsonb_set');expect(JSON.parse(f.query.mock.calls.at(-1)?.[1][1])).toEqual({stage:'profiles',reason:'PROVIDER_HTTP_503',recordedAt:expect.stringMatching(/^\d{4}-/)});
 expect(JSON.stringify(f.query.mock.calls)).not.toContain('private-');
});
it.each([400,401,429,500])('preserves the HTTP %s status from the real OpenAI SDK error without saving its body',status=>{
 const error=OpenAI.APIError.generate(status,{error:{code:'invalid_json_schema',param:'response_format',type:'invalid_request_error',message:'PRIVATE_PROVIDER_BODY'}},'PRIVATE_PROVIDER_BODY',new Headers({'x-request-id':'req_fixture'}));
 expect(liveFailureReason(error)).toBe(`PROVIDER_HTTP_${status}`);
});

it('records the actual SDK category and safe schema rejection metadata but never the provider body',async()=>{
 const error=OpenAI.APIError.generate(400,{error:{code:'invalid_json_schema',param:'response_format',message:'PRIVATE_BODY'}},'PRIVATE_BODY',new Headers({'x-request-id':'req_fixture'}));
 await recordLiveFailure('fixture-id','144',error);
 const snapshot=JSON.parse(f.query.mock.calls.at(-1)?.[1][1]);expect(snapshot).toMatchObject({stage:'144',reason:'PROVIDER_HTTP_400',provider:{service:'openai',category:'BadRequestError',status:400,code:'invalid_json_schema',param:'response_format',requestId:'req_fixture'}});expect(JSON.stringify(snapshot)).not.toContain('PRIVATE_');
 expect(failureSnapshot('144','PROVIDER_HTTP_400',{service:'openai',category:'BadRequestError',code:'PRIVATE_BODY',param:'PRIVATE_KEY',requestId:'sk-private-key',message:'PRIVATE_TEXT'})).toEqual({stage:'144',reason:'PROVIDER_HTTP_400',provider:{service:'openai',category:'BadRequestError'}});
});
it('distinguishes a real SDK timeout or connection failure from an incomplete model response',()=>{
 expect(liveFailureReason(new OpenAI.APIConnectionTimeoutError())).toBe('AI_REQUEST_TIMEOUT');
 expect(liveFailureReason(new OpenAI.APIConnectionError({message:'PRIVATE_NETWORK_RESPONSE'}))).toBe('AI_CONNECTION_FAILED');
});
it.each(['live-audience-522','live-quota-audience-522'])('retains a CPU failure thrown by the Workflow engine at %s even when no paid stage recorded an error',async step=>{
 const {recordWorkflowFailure}=await import('../src/server/live/failure');const {WorkflowStepFailure}=await import('../src/server/live/workflow-failure');vi.spyOn(console,'error').mockImplementation(()=>{});
 await recordWorkflowFailure('fixture-id',new WorkflowStepFailure(step,Error('Worker exceeded CPU time limit.')));
 const saved=JSON.parse(f.query.mock.calls.at(-1)?.[1][1]);expect(saved).toMatchObject({stage:'workflow',reason:'WORKFLOW_CPU_LIMIT',step,recordedAt:expect.any(String)});
 expect(failureSnapshot(saved.stage,saved.reason)).toEqual({stage:'workflow',reason:'WORKFLOW_CPU_LIMIT'});
});
