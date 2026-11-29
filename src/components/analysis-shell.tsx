'use client';
import {useState,type ReactNode} from 'react';
import {BarChart3,Link2,History,LogOut,ShieldCheck} from 'lucide-react';
export default function AnalysisShell({children,historyOnly}:{children:ReactNode;historyOnly:boolean}){
 const [leaving,setLeaving]=useState(false),[error,setError]=useState(false);
 async function logout(){
  setLeaving(true);setError(false);
  try{const response=await fetch('/api/logout',{method:'POST'});if(!response.ok)throw Error();location.href='/login';}
  catch{setError(true);setLeaving(false);}
 }
 return <div className="analysis-workspace">
  <aside className="analysis-sidebar">
   <a href="/analyze" className="brand" aria-label="Reach Insight 分析画面"><span className="brand-symbol"><BarChart3 size={24}/></span><span>reach<span className="brand-light">insight</span></span></a>
   <span className="analysis-nav-label">ワークスペース</span>
   <nav aria-label="ワークスペース">
    <a href="/analyze" aria-current={!historyOnly?'page':undefined}><Link2 size={19}/>投稿を分析する</a>
    <a href="/analyze/history" aria-current={historyOnly?'page':undefined}><History size={19}/>分析履歴</a>
   </nav>
   <div className="analysis-sidebar-note"><ShieldCheck size={20}/><p>公開情報から、<br/>反応の中身を知る。</p></div>
  </aside>
  <div className="analysis-workspace-body">
   <header className="analysis-topbar"><span>ワークスペース <span aria-hidden="true"> / </span> <strong>{historyOnly?'分析履歴':'投稿分析'}</strong></span><div><span className="analysis-environment">Instagram</span><button className="analysis-logout" onClick={()=>void logout()} disabled={leaving}><LogOut size={16}/>{leaving?'ログアウト中…':'ログアウト'}</button></div></header>
   {error&&<p className="error" role="alert">ログアウトできませんでした。もう一度お試しください。</p>}
   {children}
  </div>
 </div>;
}
