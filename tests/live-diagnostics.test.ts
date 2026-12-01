import {afterEach,expect,it,vi} from 'vitest';
const f=vi.hoisted(()=>({query:vi.fn()}));
vi.mock('../src/server/db',()=>({query:f.query}));
import {diagnosticSnapshot,latestLiveDiagnostic} from '../src/server/live/diagnostics';
afterEach(()=>vi.resetAllMocks());
it('shows saved counts and retention separately for post, comment and liker acquisition',()=>{
 const result=diagnosticSnapshot({checkpoint:{status:'ready',runs:[{key:'post',status:'verified',cleanup:'deleted',summary:{postRecords:1}},{key:'comments',status:'verified',cleanup:'deleted',summary:{commentRecords:10}},{key:'likes',status:'RUNNING',phase:'waiting',cleanup:'retained_for_recovery',failureReason:'PROVIDER_HTTP_502',runId:'PRIVATE_RUN'}]}},[]);
 expect(result.acquisitionRuns.map(r=>r.savedRecords)).toEqual([1,10,null]);
 expect(result.acquisitionRuns[2]).toMatchObject({step:'likes',status:'RUNNING',phase:'waiting',cleanup:'retained_for_recovery',reason:'PROVIDER_HTTP_502'});
 expect(JSON.stringify(result)).not.toContain('PRIVATE_RUN');
});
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

it('reads old stopped profile journals without assuming a stale running status is the current provider status',()=>{
 const snapshot=diagnosticSnapshot({status:'manual_check_required',checkpoint:{names:Array(500).fill('private-name'),profileInputs:[{username:'private-name',text:'private-text'}],profileJournal:{runs:[{key:'profiles',runId:'private-run-id',status:'RUNNING',capUsd:1.3,costUsd:1.1,cleanup:'deleted',summary:{profileRecords:20},token:'private-token',message:'private-message'}]}}},[]);
 expect(snapshot.targetPeople).toBe(500);expect(snapshot.savedProfiles).toBe(1);
 expect(snapshot.profileRuns[0]).toMatchObject({status:'RUNNING',phase:'unknown',cleanup:'deleted',costUsd:1.1,savedRecords:20,reason:'UNCLASSIFIED'});
 expect(JSON.stringify(snapshot)).not.toContain('private-');expect(snapshot.canRecover).toBe(false);
});
it('does not display missing or malformed saved counts as confirmed zero and strips forged failure details',()=>{
 const snapshot=diagnosticSnapshot({checkpoint:{failure:{stage:'private-stage',reason:'private-response'},profileJournal:{runs:[{costUsd:-1,capUsd:'private-value',status:'private-status',phase:'private-phase',failureReason:'private-message',summary:{profileRecords:5000}}]}}},[]);
 expect(snapshot.targetPeople).toBeNull();expect(snapshot.savedProfiles).toBeNull();expect(snapshot.profileRuns[0].savedRecords).toBeNull();
 expect(snapshot.failure).toEqual({stage:'unknown',reason:'UNCLASSIFIED'});expect(JSON.stringify(snapshot)).not.toContain('private-');
});
it('shows safe provider metadata, the failure time and continuation state without exposing the request or raw response',()=>{
 const failure={stage:'144',reason:'PROVIDER_HTTP_400',recordedAt:'2026-11-30T13:00:00.000Z',provider:{service:'openai',category:'BadRequestError',status:400,code:'invalid_json_schema',param:'response_format',requestId:'req_fixture',body:'PRIVATE_BODY',headers:{authorization:'PRIVATE_KEY'}}};
 const result=diagnosticSnapshot({checkpoint:{failure,aiContinuation:{index:144,dispatch:'confirmed',workflowId:'PRIVATE_WORKFLOW'},pendingResponse:{operation:'campaign_person',content:'PRIVATE_RESPONSE'}}},[]);
 expect(result.failure).toEqual({stage:'144',reason:'PROVIDER_HTTP_400',provider:{service:'openai',category:'BadRequestError',status:400,code:'invalid_json_schema',param:'response_format',requestId:'req_fixture'}});expect(result.failureRecordedAt).toBe('2026-11-30T13:00:00.000Z');expect(result.aiContinuation).toEqual({index:144,dispatch:'confirmed'});expect(JSON.stringify(result)).not.toContain('PRIVATE_');
});
