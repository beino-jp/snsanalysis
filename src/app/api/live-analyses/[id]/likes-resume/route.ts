import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {requireInternalMutation} from '@/server/auth';
import {resumeDeletedLikers} from '@/server/live/likes-recovery';
import {reportLiveFailure,liveFailureReason} from '@/server/live/failure';
import type {RecoveryWorkflow} from '@/server/live/recovery';
export async function POST(req:NextRequest,context:{params:Promise<{id:string}>}){
 let id='unknown';
 try{
  const owner=await requireInternalMutation();
  id=z.string().uuid().parse((await context.params).id);
  const {review}=z.object({review:z.string().regex(/^[a-f0-9]{64}$/)}).strict().parse(await req.json());
  if(process.env.DEPLOY_TARGET!=='cloudflare')throw Error('WORKFLOW_REQUIRED');
  const {getCloudflareContext}=await import('@opennextjs/cloudflare');
  const {env}=await getCloudflareContext({async:true});
  const binding=(env as {LIVE_ANALYSIS_WORKFLOW?:RecoveryWorkflow}).LIVE_ANALYSIS_WORKFLOW;
  if(!binding)throw Error('WORKFLOW_REQUIRED');
  return NextResponse.json(await resumeDeletedLikers(owner,id,review,binding),{headers:{'Cache-Control':'no-store'}});
 }catch(error){
  reportLiveFailure(id,'recovery',error);
  const message=error instanceof Error?error.message:'';
  const unconfirmed=message==='RECOVERY_DISPATCH_UNCONFIRMED';
  const diagnostic=unconfirmed?'DISPATCH_UNCONFIRMED':liveFailureReason(error);
  const detail=diagnostic==='PROVIDER_HTTP_403'?'Apifyの実行記録の読み取りが拒否されました。接続用トークンのアカウントと読み取り権限を確認してください。':diagnostic==='LIKES_PRIOR_RUN_UNCONFIRMED'?'元の実行が外部に残っています。再取得せず、元の実行と保存状況の照合が必要です。':'再取得の条件を確認できませんでした。元の予約枠と保存済みデータは保持しています。画面を更新して管理者へ確認してください。';
  return NextResponse.json({error:unconfirmed?'再開の開始を確認できませんでした。元の予約枠は保持しています。再操作や新しい分析の登録はせず、状態画面を更新してください。':detail,diagnostic},{status:409,headers:{'Cache-Control':'no-store'}});
 }
}
