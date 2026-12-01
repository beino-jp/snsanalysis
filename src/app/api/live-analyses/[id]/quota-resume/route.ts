import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {requireInternalMutation} from '@/server/auth';
import {previewProfileQuota,resumeProfileQuota} from '@/server/live/profile-quota-resume';
import type {RecoveryWorkflow} from '@/server/live/recovery';
export async function POST(req:NextRequest,context:{params:Promise<{id:string}>}){
 try{
  const owner=await requireInternalMutation(),id=z.string().uuid().parse((await context.params).id);
  const input=z.discriminatedUnion('action',[z.object({action:z.literal('preview')}).strict(),z.object({action:z.literal('start'),review:z.string().regex(/^[a-f0-9]{64}$/)}).strict()]).parse(await req.json());
  if(process.env.DEPLOY_TARGET!=='cloudflare')throw Error('WORKFLOW_REQUIRED');
  const {getCloudflareContext}=await import('@opennextjs/cloudflare'),{env}=await getCloudflareContext({async:true});
  const binding=(env as {LIVE_ANALYSIS_WORKFLOW?:RecoveryWorkflow}).LIVE_ANALYSIS_WORKFLOW;if(!binding)throw Error('WORKFLOW_REQUIRED');
  return NextResponse.json(input.action==='preview'?await previewProfileQuota(owner,id,binding):await resumeProfileQuota(owner,id,input.review,binding),{headers:{'Cache-Control':'no-store'}});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  const message=code==='PROFILE_QUOTA_ACCOUNT_LIMIT'?'Apifyの有料プランと残りの利用枠を確認できません。課金したアカウントと接続先を確認してください。':code==='PROFILE_QUOTA_RUN_UNCONFIRMED'?'停止した時間帯の実行履歴を確認する必要があります。新しく開始せず管理者へお伝えください。':code==='PROFILE_QUOTA_AUDIT_WAIT'?'取得先の履歴への反映を待っています。少し時間を置いて確認してください。':code==='RECOVERY_WORKFLOW_NOT_STOPPED'?'以前の処理の終了を確認できません。開始せず状態を更新してください。':code==='ANALYSIS_ESTIMATE_LIMIT'?'発生済みの費用を含めると3,000円枠を超えるため再開できません。':'再開の確認ができませんでした。状態画面を更新してください。再操作や新しい分析の登録はしないでください。';
  return NextResponse.json({error:message},{status:409,headers:{'Cache-Control':'no-store'}});
 }
}
