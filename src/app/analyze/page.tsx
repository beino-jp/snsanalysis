import { redirect } from 'next/navigation';
import { requireAuth } from '@/server/auth';
import { liveLimits } from '@/server/live/budget';
import LiveAnalysis from '@/components/live-analysis';
export const dynamic='force-dynamic';
export default async function AnalyzePage({searchParams}:{searchParams:Promise<{sample?:string;url?:string;brief?:string}>}){
  try{await requireAuth();}catch{redirect('/login');}
  let enabled=false;
  try{liveLimits();enabled=process.env.DEPLOY_TARGET==='cloudflare';}catch{}
  const params=await searchParams;
  return <LiveAnalysis enabled={enabled} initialSampleSize={params.sample==='200'?200:1000} initialUrl={typeof params.url==='string'&&params.url.length<=500?params.url:''} initialBrief={typeof params.brief==='string'&&params.brief.length<=1500?params.brief:''}/>;
}
