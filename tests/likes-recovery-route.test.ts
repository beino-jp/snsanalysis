import {afterEach,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
const m=vi.hoisted(()=>({auth:vi.fn(),context:vi.fn(),resume:vi.fn()}));
vi.mock('../src/server/auth',()=>({requireInternalMutation:m.auth}));
vi.mock('@opennextjs/cloudflare',()=>({getCloudflareContext:m.context}));
vi.mock('../src/server/live/likes-recovery',()=>({resumeDeletedLikers:m.resume}));
import {POST} from '../src/app/api/live-analyses/[id]/likes-resume/route';
const id='00000000-0000-4000-8000-000000000001',context={params:Promise.resolve({id})};
const request=(body:unknown)=>new NextRequest(`https://test.example.test/api/live-analyses/${id}/likes-resume`,{method:'POST',body:JSON.stringify(body)});
afterEach(()=>{vi.resetAllMocks();vi.unstubAllEnvs();});
function configure(){vi.stubEnv('DEPLOY_TARGET','cloudflare');m.auth.mockResolvedValue('admin@example.test');m.context.mockResolvedValue({env:{LIVE_ANALYSIS_WORKFLOW:{}}});}
it('requires internal mutation authorization before looking up a workflow or provider',async()=>{
 m.auth.mockRejectedValue(Error('FORBIDDEN'));expect((await POST(request({review:'a'.repeat(64)}),context)).status).toBe(409);expect(m.context).not.toHaveBeenCalled();expect(m.resume).not.toHaveBeenCalled();
});
it.each([{},{review:'invalid'},{review:'a'.repeat(64),owner:'other@example.test'}])('refuses malformed or owner-supplied requests: %j',async body=>{
 configure();expect((await POST(request(body),context)).status).toBe(409);expect(m.context).not.toHaveBeenCalled();expect(m.resume).not.toHaveBeenCalled();
});
it('uses the authenticated owner and reports only the acknowledged analysis id',async()=>{
 configure();m.resume.mockResolvedValue({id});const response=await POST(request({review:'a'.repeat(64)}),context);
 expect(await response.json()).toEqual({id});expect(response.headers.get('Cache-Control')).toBe('no-store');expect(m.resume).toHaveBeenCalledExactlyOnceWith('admin@example.test',id,'a'.repeat(64),{});
});
it('distinguishes a refused read from an uncertain start without exposing provider content',async()=>{
 configure();m.resume.mockRejectedValueOnce(Object.assign(Error('PRIVATE_RESPONSE_AND_TOKEN'),{statusCode:403}));
 const denied=await(await POST(request({review:'a'.repeat(64)}),context)).json();expect(denied).toMatchObject({diagnostic:'PROVIDER_HTTP_403',error:expect.stringContaining('読み取り')});expect(JSON.stringify(denied)).not.toContain('PRIVATE');
 m.resume.mockRejectedValueOnce(Error('RECOVERY_DISPATCH_UNCONFIRMED'));expect(await(await POST(request({review:'a'.repeat(64)}),context)).json()).toMatchObject({diagnostic:'DISPATCH_UNCONFIRMED',error:expect.stringContaining('再操作や新しい分析の登録はせず')});
});
