import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
const mocks=vi.hoisted(()=>({origin:vi.fn(),authenticate:vi.fn(),session:vi.fn(),limit:vi.fn(),log:vi.fn()}));
vi.mock('../src/server/auth',()=>({requireOrigin:mocks.origin,authenticate:mocks.authenticate,createSession:mocks.session,cookieOptions:()=>({httpOnly:true})}));
vi.mock('../src/server/login-rate-limit',()=>({consumeLoginAttempt:mocks.limit}));
vi.mock('../src/server/auth-diagnostics',async original=>({...await original<any>(),reportAuthFailure:mocks.log}));
import {POST} from '../src/app/api/login/route';
function request(body=JSON.stringify({email:' User@Example.test ',password:'fixture-password'}),origin='https://app.example.test'){
 return new NextRequest('https://app.example.test/api/login',{method:'POST',headers:{host:'app.example.test',origin,'content-type':'application/json'},body});
}
beforeEach(()=>{vi.resetAllMocks();mocks.limit.mockResolvedValue({allowed:true,retryAfter:0});mocks.authenticate.mockResolvedValue('user@example.test');mocks.session.mockResolvedValue('fixture-session');});
afterEach(()=>vi.restoreAllMocks());
it('throttles before authentication and returns a private retry response without issuing a cookie',async()=>{
 mocks.limit.mockResolvedValue({allowed:false,retryAfter:42});
 const response=await POST(request());
 expect(response.status).toBe(429);expect(response.headers.get('Retry-After')).toBe('42');expect(response.headers.get('Cache-Control')).toBe('no-store');
 expect(mocks.authenticate).not.toHaveBeenCalled();expect(mocks.session).not.toHaveBeenCalled();expect(response.headers.get('set-cookie')).toBeNull();
});
it('fails closed on counter storage errors without revealing credentials or touching Supabase',async()=>{
 mocks.limit.mockRejectedValue(Error('private-database-url'));
 const response=await POST(request());expect(response.status).toBe(503);
 expect(JSON.stringify(await response.json())).not.toContain('private-');expect(mocks.authenticate).not.toHaveBeenCalled();
 expect(response.headers.get('set-cookie')).toBeNull();expect(mocks.log.mock.calls[0][1]).toMatchObject({stage:'rate_limit'});
});
it('normalizes the email, counts successful attempts and issues a non-cacheable session',async()=>{
 const response=await POST(request());expect(response.status).toBe(200);
 expect(mocks.limit.mock.calls[0][1]).toBe('user@example.test');expect(mocks.authenticate).toHaveBeenCalledExactlyOnceWith('user@example.test','fixture-password');
 expect(response.cookies.get('reach-session')?.value).toBe('fixture-session');expect(response.headers.get('Cache-Control')).toBe('no-store');
});
it('counts malformed and oversized inputs by IP only, without sending them to authentication',async()=>{
 for(const body of ['{','{}',JSON.stringify({email:'user@example.test',password:'x'.repeat(9000)})]){
  const response=await POST(request(body));expect(response.status).toBe(401);
 }
 expect(mocks.limit.mock.calls.every(call=>call[1]===null)).toBe(true);expect(mocks.authenticate).not.toHaveBeenCalled();
});
it('rejects foreign origins before touching counters or credentials',async()=>{
 const response=await POST(request(undefined,'https://foreign.example.test'));
 expect(response.status).toBe(403);expect(mocks.limit).not.toHaveBeenCalled();expect(mocks.authenticate).not.toHaveBeenCalled();
});
