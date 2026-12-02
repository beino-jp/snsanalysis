import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
import {liveView} from '../src/server/live/view';
const f=vi.hoisted(()=>({auth:vi.fn(),mutation:vi.fn(),owned:vi.fn(),reserve:vi.fn(),dispatch:vi.fn(),estimate:vi.fn(),capacity:vi.fn(),ready:vi.fn()}));
vi.mock('../src/server/auth',()=>({requireAuth:f.auth,requireMutation:f.mutation}));
vi.mock('../src/server/live/budget',async original=>({...await original<any>(),ownedLive:f.owned,reserveLive:f.reserve,liveLimits:()=>({monthly:15000}),liveUrl:(v:string)=>v,canReserveLive:f.capacity,expandedBudgetReady:f.ready}));
vi.mock('../src/server/live/estimate',async original=>({...await original<any>(),estimateLive:f.estimate}));
vi.mock('../src/server/live/dispatch',()=>({dispatchLive:f.dispatch}));
import {POST as quote} from '../src/app/api/live-analyses/quote/route';
import {GET,POST as start} from '../src/app/api/live-analyses/route';
const url='https://www.instagram.com/p/FIXTURE_ONLY/',request=(body:unknown)=>new NextRequest('https://test.example.test/api/live-analyses',{method:'POST',body:JSON.stringify(body)});
const monetary= /"[^"\n]*(?:cost|yen|budget|ceiling|price)[^"\n]*":|USD|円|費用|予算|料金/i;
beforeEach(()=>{f.auth.mockResolvedValue('client@example.test');f.mutation.mockResolvedValue('client@example.test');f.estimate.mockReturnValue(2989);f.ready.mockResolvedValue(true);f.capacity.mockResolvedValue(true);vi.stubEnv('DEPLOY_TARGET','cloudflare');});
afterEach(()=>{vi.resetAllMocks();vi.unstubAllEnvs();});
it('returns start eligibility without sending estimates or budget limits to a client',async()=>{
 const response=await quote(request({url})),body=await response.json();expect(response.status).toBe(200);expect(body).toMatchObject({url,scopeMode:'available_likes',canStart:true});expect(JSON.stringify(body)).not.toMatch(monetary);expect(f.capacity).toHaveBeenCalledWith(3000);expect(f.reserve).not.toHaveBeenCalled();expect(f.dispatch).not.toHaveBeenCalled();
});
it('keeps the server estimate ceiling and monthly check while hiding their financial details',async()=>{
 f.estimate.mockReturnValueOnce(3001);const refused=await quote(request({url}));expect(refused.status).toBe(400);expect(JSON.stringify(await refused.json())).not.toMatch(monetary);expect(f.capacity).not.toHaveBeenCalled();
 f.capacity.mockResolvedValueOnce(false);expect(await(await quote(request({url}))).json()).toMatchObject({canStart:false});expect(f.reserve).not.toHaveBeenCalled();
});
it('does not return stored costs or internal billing errors in history and leaves server data intact',async()=>{
 const row={id:'fixture',status:'budget_stopped',ceiling_yen:3000,actual_yen:3001,cost_usd:10.001,error:'PRIVATE_PROVIDER 3,000円 費用の確認 USD',report:null},before=JSON.stringify(row);f.owned.mockResolvedValue([row]);
 const body=await(await GET()).json();expect(body).toMatchObject([{status:'manual_check_required',error:expect.stringContaining('管理者')}]);expect(JSON.stringify(body)).not.toMatch(monetary);expect(JSON.stringify(body)).not.toContain('PRIVATE_PROVIDER');expect(JSON.stringify(row)).toBe(before);
 expect(liveView({...row,status:'manual_check_required'})).not.toHaveProperty('costUsd');
});
it('hides reservation-limit failures without dispatching a paid workflow',async()=>{
 f.reserve.mockRejectedValue(Error('MONTHLY_BUDGET_LIMIT'));const response=await start(request({url,requestKey:'00000000-0000-4000-8000-000000000001'}));expect(response.status).toBe(400);expect(JSON.stringify(await response.json())).not.toMatch(monetary);expect(f.dispatch).not.toHaveBeenCalled();
});
it('quotes 200 people against its smaller reservation without financial fields or any execution',async()=>{
 f.estimate.mockReturnValueOnce(610);
 const response=await quote(request({url,sampleSize:200})),body=await response.json();
 expect(response.status).toBe(200);expect(body).toMatchObject({sampleSize:200,scopeMode:'available_likes',canStart:true});expect((body as {scope:string}).scope).toContain('いいね最大180人');expect(f.capacity).toHaveBeenCalledWith(700);expect(JSON.stringify(body)).not.toMatch(monetary);expect(f.reserve).not.toHaveBeenCalled();expect(f.dispatch).not.toHaveBeenCalled();
 for(const sampleSize of [199,1000,'200'])expect((await quote(request({url,sampleSize}))).status).toBe(400);
});
