import { redirect } from 'next/navigation';
import { requireAuth } from '@/server/auth';
import { liveLimits } from '@/server/live/budget';
import LiveAnalysis from '@/components/live-analysis';
export const dynamic='force-dynamic';
export default async function AnalyzePage(){
  try{await requireAuth();}catch{redirect('/login');}
  let enabled=false;
  try{liveLimits();enabled=process.env.DEPLOY_TARGET==='cloudflare';}catch{}
  return <LiveAnalysis enabled={enabled}/>;
}
