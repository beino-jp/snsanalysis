import {afterEach,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
const mocks=vi.hoisted(()=>({auth:vi.fn(),context:vi.fn(),preview:vi.fn(),resume:vi.fn()}));
vi.mock('../src/server/auth',()=>({requireInternalMutation:mocks.auth}));
vi.mock('@opennextjs/cloudflare',()=>({getCloudflareContext:mocks.context}));
vi.mock('../src/server/live/profile-quota-resume',()=>({previewProfileQuota:mocks.preview,resumeProfileQuota:mocks.resume}));
import {POST} from '../src/app/api/live-analyses/[id]/quota-resume/route';
const id='00000000-0000-4000-8000-000000000001',request=(body:unknown)=>new NextRequest(`https://test.example.test/api/live-analyses/${id}/quota-resume`,{method:'POST',body:JSON.stringify(body)}),context={params:Promise.resolve({id})};
afterEach(()=>{vi.resetAllMocks();vi.unstubAllEnvs();});
function configure(){vi.stubEnv('DEPLOY_TARGET','cloudflare');mocks.auth.mockResolvedValue('admin@example.test');mocks.context.mockResolvedValue({env:{LIVE_ANALYSIS_WORKFLOW:{}}});}
it('checks admin mutation authorization before provider inspection or Workflow access',async()=>{
 mocks.auth.mockRejectedValue(Error('FORBIDDEN'));expect((await POST(request({action:'preview'}),context)).status).toBe(409);expect(mocks.context).not.toHaveBeenCalled();expect(mocks.preview).not.toHaveBeenCalled();expect(mocks.resume).not.toHaveBeenCalled();
});
it('keeps preview and start as separate explicit actions with the authenticated owner',async()=>{
 configure();mocks.preview.mockResolvedValue({review:'a'.repeat(64)});mocks.resume.mockResolvedValue({id});
 expect(await(await POST(request({action:'preview'}),context)).json()).toEqual({review:'a'.repeat(64)});expect(mocks.resume).not.toHaveBeenCalled();expect(mocks.preview).toHaveBeenCalledExactlyOnceWith('admin@example.test',id,{});
 expect(await(await POST(request({action:'start',review:'a'.repeat(64)}),context)).json()).toEqual({id});expect(mocks.resume).toHaveBeenCalledExactlyOnceWith('admin@example.test',id,'a'.repeat(64),{});
});
it.each([{action:'start'},{action:'preview',review:'a'.repeat(64)},{action:'start',review:'bad',owner:'other'}])('rejects malformed actions before any provider read: %j',async body=>{
 configure();expect((await POST(request(body),context)).status).toBe(409);expect(mocks.context).not.toHaveBeenCalled();expect(mocks.preview).not.toHaveBeenCalled();expect(mocks.resume).not.toHaveBeenCalled();
});
it('shows bounded account/run-history guidance without provider bodies or keys',async()=>{
 configure();mocks.preview.mockRejectedValueOnce(Error('PROFILE_QUOTA_ACCOUNT_LIMIT'));
 expect(await(await POST(request({action:'preview'}),context)).json()).toEqual({error:expect.stringContaining('有料プラン')});
 mocks.preview.mockRejectedValueOnce(Error('PRIVATE_PROVIDER_BODY_AND_KEY'));const response=await POST(request({action:'preview'}),context);expect(response.headers.get('Cache-Control')).toBe('no-store');expect(JSON.stringify(await response.json())).not.toContain('PRIVATE_');
});
