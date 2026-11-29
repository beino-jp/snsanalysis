import {requireAuth,internalEmail} from '@/server/auth';
import {redirect} from 'next/navigation';
import LiveAnalysis from '@/components/live-analysis';
export const dynamic='force-dynamic';
export default async function RecordingDemo(){
 let email:string;
 try{email=await requireAuth();}catch{redirect('/login');}
 if(!internalEmail(email))redirect('/analyze');
 return <LiveAnalysis enabled internal demo/>;
}
