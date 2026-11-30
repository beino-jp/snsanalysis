import {afterEach,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
const mocks=vi.hoisted(()=>({auth:vi.fn(),context:vi.fn(),recover:vi.fn(),log:vi.fn()}));
vi.mock('../src/server/auth',()=>({requireInternalMutation:mocks.auth}));
vi.mock('@opennextjs/cloudflare',()=>({getCloudflareContext:mocks.context}));
vi.mock('../src/server/live/continuation',()=>({continueLiveAcquisition:mocks.recover}));
vi.mock('../src/server/live/failure',()=>({reportLiveFailure:mocks.log}));
import {POST} from '../src/app/api/live-analyses/[id]/continue/route';
const id='00000000-0000-4000-8000-000000000001';
const request=()=>new NextRequest(`https://test.example.test/api/live-analyses/${id}/continue`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({review:'a'.repeat(64)})});
afterEach(()=>{vi.resetAllMocks();vi.unstubAllEnvs();});
it('requires the admin mutation check before consulting bindings or changing any record',async()=>{
 mocks.auth.mockRejectedValue(Error('FORBIDDEN'));
 expect((await POST(request(),{params:Promise.resolve({id})})).status).toBe(409);
 expect(mocks.context).not.toHaveBeenCalled();expect(mocks.recover).not.toHaveBeenCalled();
});
it('uses the authenticated owner and server binding for the validated record ID',async()=>{
 vi.stubEnv('DEPLOY_TARGET','cloudflare');mocks.auth.mockResolvedValue('admin@example.test');
 const binding={};mocks.context.mockResolvedValue({env:{LIVE_ANALYSIS_WORKFLOW:binding}});mocks.recover.mockResolvedValue({id});
 expect(await (await POST(request(),{params:Promise.resolve({id})})).json()).toEqual({id});
 expect(mocks.recover).toHaveBeenCalledExactlyOnceWith('admin@example.test',id,'a'.repeat(64),binding);
});
it('rejects invalid IDs and hides provider, database, and credential details on failure',async()=>{
 vi.stubEnv('DEPLOY_TARGET','cloudflare');mocks.auth.mockResolvedValue('admin@example.test');
 await POST(request(),{params:Promise.resolve({id:'not-a-uuid'})});expect(mocks.context).not.toHaveBeenCalled();
 mocks.context.mockResolvedValue({env:{LIVE_ANALYSIS_WORKFLOW:{}}});
 mocks.recover.mockRejectedValue(Error('private-token-and-response'));
 const response=await POST(request(),{params:Promise.resolve({id})});
 expect(response.status).toBe(409);expect(JSON.stringify(await response.json())).not.toContain('private-');
});

it('rejects a missing review or client budget overrides before looking up the workflow binding',async()=>{
 mocks.auth.mockResolvedValue('admin@example.test');
 for(const body of [{},{review:'a'.repeat(64),ceilingYen:99999}]){
  const req=new NextRequest('https://test.example.test/api/live-analyses/'+id+'/continue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  expect((await POST(req,{params:Promise.resolve({id})})).status).toBe(409);
 }
 expect(mocks.context).not.toHaveBeenCalled();expect(mocks.recover).not.toHaveBeenCalled();
});
