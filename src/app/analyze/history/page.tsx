import {redirect} from 'next/navigation';
import {requireAuth} from '@/server/auth';
import LiveAnalysis from '@/components/live-analysis';
export const dynamic='force-dynamic';
export default async function AnalysisHistory(){
 try{await requireAuth();}catch{redirect('/login');}
 return <LiveAnalysis enabled={false} historyOnly/>;
}
