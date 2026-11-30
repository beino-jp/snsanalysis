import {afterEach,expect,it,vi} from 'vitest';
const f=vi.hoisted(()=>({query:vi.fn()}));
vi.mock('../src/server/db',()=>({query:f.query}));
import {diagnosticSnapshot,latestLiveDiagnostic} from '../src/server/live/diagnostics';
afterEach(()=>vi.resetAllMocks());
it('shows pre-start and ambiguous-start counts without exposing checkpoint contents or run IDs',()=>{
 const row={id:'fixture-analysis',status:'manual_check_required',created_at:'2026-11-29T00:00:00Z',ceiling_yen:300,actual_yen:null,checkpoint:{status:'manual_check_required',runs:[{key:'post',status:'start_unknown'},{key:'comments',runId:'private-run-id'}],profileJournal:{runs:[]},audience:{people:[{username:'private-user',evidence:'private-text'}]},pendingResponse:{content:'private-response'},token:'private-token',url:'private-url'}};
 const snapshot=diagnosticSnapshot(row,[{key:'acquire',state:'started',secret:'private-token'},{key:'secret-stage',state:'private-token'}]);
 expect(snapshot.acquisitionRecords).toBe(2);expect(snapshot.acquisitionRunIds).toBe(1);expect(snapshot.actualYen).toBeNull();expect(snapshot.pendingAiResponse).toBe(true);
 expect(snapshot.operations).toEqual([{stage:'acquire',state:'started'}]);
 expect(JSON.stringify(snapshot)).not.toContain('private-');
});
it('keeps an empty preflight snapshot distinct from any external-start record',()=>{
 const snapshot=diagnosticSnapshot({id:'fixture',checkpoint:{status:'created',runs:[],audience:{people:[]}},status:'manual_check_required'},[{key:'acquire',state:'started'}]);
 expect(snapshot).toMatchObject({acquireState:'created',acquisitionRecords:0,profileRecords:0,analyzedPeople:0,pendingAiResponse:false});
});
it('scopes the latest record lookup to the authenticated owner and performs only reads',async()=>{
 f.query.mockResolvedValueOnce([{id:'fixture',status:'manual_check_required',checkpoint:{runs:[]}}]).mockResolvedValueOnce([]);
 await latestLiveDiagnostic('Owner@Example.test');
 expect(f.query.mock.calls[0][1]).toEqual(['owner@example.test']);expect(f.query.mock.calls[1][1]).toEqual(['fixture']);
 for(const [sql]of f.query.mock.calls)expect(sql).toMatch(/^SELECT /);
});
it('counts completed audiences after raw checkpoints are cleared and includes the expanded numeric stages without exposing identities',()=>{
 const result=diagnosticSnapshot({status:'completed',checkpoint:{},report:{audience:{people:[{username:'private-id'}]}}},[{key:'1019',state:'completed'},{key:'1020',state:'started'}]);
 expect(result.analyzedPeople).toBe(1);expect(result.operations).toEqual([{stage:'1019',state:'completed'}]);expect(JSON.stringify(result)).not.toContain('private-id');
});
