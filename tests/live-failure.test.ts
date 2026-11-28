import {afterEach,expect,it,vi} from 'vitest';
import {liveFailureReason,reportLiveFailure} from '../src/server/live/failure';
afterEach(()=>vi.restoreAllMocks());
it('classifies runtime and provider failures without their response text',()=>{
 expect(liveFailureReason(new TypeError('Protocol "https:" not supported. Expected "http:"'))).toBe('HTTPS_TRANSPORT_UNSUPPORTED');
 expect(liveFailureReason({statusCode:401,message:'private-provider-body'})).toBe('PROVIDER_HTTP_401');
 expect(liveFailureReason({code:'private-token',message:'private-database-url'})).toBe('UNCLASSIFIED');
});
it('logs only fixed identifiers and validated stage/id values',()=>{
 const logger=vi.spyOn(console,'error').mockImplementation(()=>{});
 reportLiveFailure('private-user','private-token',{message:'private-password',response:{token:'private-provider-key'}});
 expect(logger).toHaveBeenCalledExactlyOnceWith(JSON.stringify({event:'LIVE_FLOW_FAILED',id:'unknown',stage:'unknown',reason:'UNCLASSIFIED'}));
});
