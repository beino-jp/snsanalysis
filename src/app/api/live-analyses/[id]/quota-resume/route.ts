import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {requireInternalMutation} from '@/server/auth';
import {previewProfileQuota,resumeProfileQuota} from '@/server/live/profile-quota-resume';
import type {RecoveryWorkflow} from '@/server/live/recovery';
import {quotaAuditStep,quotaAuditFailure} from '@/server/live/quota-audit-error';
export async function POST(req:NextRequest,context:{params:Promise<{id:string}>}){
 try{
  const owner=await quotaAuditStep('authorization',requireInternalMutation),id=await quotaAuditStep('input',async()=>z.string().uuid().parse((await context.params).id));
  const input=await quotaAuditStep('input',async()=>z.discriminatedUnion('action',[z.object({action:z.literal('preview')}).strict(),z.object({action:z.literal('start'),review:z.string().regex(/^[a-f0-9]{64}$/)}).strict()]).parse(await req.json()));
  await quotaAuditStep('configuration',()=>{if(process.env.DEPLOY_TARGET!=='cloudflare')throw Error('WORKFLOW_REQUIRED');});
  const {env}=await quotaAuditStep('configuration',async()=>{const {getCloudflareContext}=await import('@opennextjs/cloudflare');return getCloudflareContext({async:true});});
  const binding=await quotaAuditStep('configuration',()=>{const value=(env as {LIVE_ANALYSIS_WORKFLOW?:RecoveryWorkflow}).LIVE_ANALYSIS_WORKFLOW;if(!value)throw Error('WORKFLOW_REQUIRED');return value;});
  const result=input.action==='preview'?await quotaAuditStep('source',()=>previewProfileQuota(owner,id,binding)):await quotaAuditStep('dispatch',()=>resumeProfileQuota(owner,id,input.review,binding));
  return NextResponse.json(result,{headers:{'Cache-Control':'no-store'}});
 }catch(error){
  const {stage,reason,diagnostic,error:message}=quotaAuditFailure(error);
  console.error(JSON.stringify({event:'PROFILE_QUOTA_AUDIT_FAILED',stage,reason}));
  return NextResponse.json({error:message,diagnostic},{status:409,headers:{'Cache-Control':'no-store'}});
 }
}
