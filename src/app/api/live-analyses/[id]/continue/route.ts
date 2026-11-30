import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {requireInternalMutation} from '@/server/auth';
import {type RecoveryWorkflow} from '@/server/live/recovery'
import {continueLiveAcquisition} from '@/server/live/continuation';
import {reportLiveFailure} from '@/server/live/failure';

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
  return NextResponse.json(await continueLiveAcquisition(owner,id,review,binding));
 }catch(error){
  reportLiveFailure(id,'recovery',error);
  return NextResponse.json({error:'再開を確認できませんでした。予約枠は維持しています。状態確認画面を更新し、再操作せず管理者へお問い合わせください。'},{status:409});
 }
}
