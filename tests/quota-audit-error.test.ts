import {expect,it} from 'vitest';
import {quotaAuditStep,quotaAuditFailure} from '../src/server/live/quota-audit-error';
it.each(['account','limits','runs'] as const)('identifies rejected %s reads without credentials or provider bodies',async stage=>{
 const error=await quotaAuditStep(stage,()=>{throw Object.assign(Error('PRIVATE_TOKEN_URL_AND_BODY'),{statusCode:403,code:'PRIVATE_PROVIDER_CODE'});}).catch(e=>e);
 const diagnostic=quotaAuditFailure(error);expect(diagnostic).toMatchObject({stage,reason:'HTTP_403',diagnostic:`${stage.toUpperCase()}:HTTP_403`});expect(diagnostic.error).toContain('読み取り権限');expect(JSON.stringify(diagnostic)).not.toContain('PRIVATE');
});
it('preserves the first failed step through outer wrappers',async()=>{
 const error=await quotaAuditStep('source',()=>quotaAuditStep('workflow',()=>{throw Error('PRIVATE_WORKFLOW_BODY');})).catch(e=>e);
 expect(quotaAuditFailure(error)).toMatchObject({stage:'workflow',reason:'UNCLASSIFIED',diagnostic:'WORKFLOW:UNCLASSIFIED'});
});
it('distinguishes DB and network failures from a pending paid dispatch',async()=>{
 const error=await quotaAuditStep('source',()=>{throw {code:'42P01',message:'PRIVATE_SQL'};}).catch(e=>e);
 expect(quotaAuditFailure(error).diagnostic).toBe('SOURCE:42P01');
 const timeout=await quotaAuditStep('runs',()=>{throw {code:'ECONNABORTED',message:'PRIVATE_URL'};}).catch(e=>e);
 expect(quotaAuditFailure(timeout).diagnostic).toBe('RUNS:TIMEOUT');
 expect(quotaAuditFailure(Error('RECOVERY_DISPATCH_UNCONFIRMED')).error).toContain('押し直さず');
});
