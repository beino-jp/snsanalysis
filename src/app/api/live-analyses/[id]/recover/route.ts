import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {requireInternalMutation} from '@/server/auth';
import {recoverLivePreflight,type RecoveryWorkflow} from '@/server/live/recovery';
import {reportLiveFailure} from '@/server/live/failure';

export async function POST(_:NextRequest,context:{params:Promise<{id:string}>}){
 let id='unknown';
 try{
  const owner=await requireInternalMutation();
  id=z.string().uuid().parse((await context.params).id);
  if(process.env.DEPLOY_TARGET!=='cloudflare')throw Error('WORKFLOW_REQUIRED');
  const {getCloudflareContext}=await import('@opennextjs/cloudflare');
  const {env}=await getCloudflareContext({async:true});
  const binding=(env as {LIVE_ANALYSIS_WORKFLOW?:RecoveryWorkflow}).LIVE_ANALYSIS_WORKFLOW;
  if(!binding)throw Error('WORKFLOW_REQUIRED');
  return NextResponse.json(await recoverLivePreflight(owner,id,binding));
 }catch(error){
  reportLiveFailure(id,'recovery',error);
  return NextResponse.json({error:'再開を確認できませんでした。予約枠は維持しています。状態確認画面を更新し、再操作せず管理者へお問い合わせください。'},{status:409});
 }
}
