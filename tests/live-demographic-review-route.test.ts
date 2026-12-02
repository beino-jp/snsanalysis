import {afterEach,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
const service=vi.hoisted(()=>({auth:vi.fn(),query:vi.fn()}));
vi.mock('../src/server/auth',()=>({requireAuth:service.auth}));
vi.mock('../src/server/db',()=>({query:service.query}));
import {GET} from '../src/app/api/live-analyses/[id]/demographics/route';
const id='00000000-0000-4000-8000-000000000022';
const get=()=>GET(new NextRequest('https://example.test'),{params:Promise.resolve({id})});
afterEach(()=>vi.resetAllMocks());
it('requires a signed-in owner and selects only that completed analysis',async()=>{
 service.auth.mockRejectedValueOnce(Error());expect((await get()).status).toBe(401);
 expect(service.query).not.toHaveBeenCalled();
 service.auth.mockResolvedValue('OWNER@example.test');service.query.mockResolvedValue([]);
 expect((await get()).status).toBe(404);
 const [sql,args]=service.query.mock.calls[0];expect(sql).toContain('owner_email=$1 AND id=$2');expect(sql).toContain("status='completed'");expect(args).toEqual(['owner@example.test',id]);
});
it('returns revised aggregates for the full audience and reaction cohorts without replay text or writes',async()=>{
 const unknown={value:'不明',confidence:0,reason:'',evidence:[]};
 const username='fixture_handle',reference='2026-12-01T00:00:00.000Z';
 const report={scopeMode:'available_likes',engagements:{comments:[username],likes:[username]},audience:{people:[{username,status:'private',gender:unknown,age:unknown,interests:[],description:''}]},
 qualityReplay:{version:1,reference,people:[{username,private:true,sources:[{text:'男性 / 40代後半',field:'biography',publishedAt:null}]}]}};
 service.auth.mockResolvedValue('owner@example.test');service.query.mockResolvedValue([{id,status:'completed',report}]);
 const response=await get(),text=await response.text(),view=JSON.parse(text).report;
 expect(response.status).toBe(200);expect(response.headers.get('Cache-Control')).toContain('no-store');
 for(const group of [view,view.cohorts.likes,view.cohorts.comments])expect(group).toMatchObject({gender:{男性:1},age:{'40代':1}});
 expect(text).not.toMatch(/fixture_handle|40代後半|qualityReplay|sources|evidence/);expect(service.query).toHaveBeenCalledTimes(1);
});
