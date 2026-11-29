import Dashboard from '@/components/dashboard';
import {requireAuth,internalEmail} from '@/server/auth';
import {redirect} from 'next/navigation';
export const dynamic='force-dynamic';
export default async function MockPage(){
 let email:string;
 try{email=await requireAuth();}catch{redirect('/login');}
 if(!internalEmail(email))redirect('/analyze');
 return <><div className="legacy-mock-notice">開発用モック・架空データです。実データの履歴とは別です。 <a href="/analyze">実データ分析へ戻る →</a></div><Dashboard/></>;
}
