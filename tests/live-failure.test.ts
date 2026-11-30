import {afterEach,expect,it,vi} from 'vitest';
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
 expect(f.query).toHaveBeenCalledWith(expect.stringContaining('jsonb_set'),['fixture-id',JSON.stringify({stage:'profiles',reason:'PROVIDER_HTTP_503'})]);
 expect(JSON.stringify(f.query.mock.calls)).not.toContain('private-');
});
