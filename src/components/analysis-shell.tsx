'use client';
import {useState,type ReactNode} from 'react';
import {BarChart3,Link2,History,PlayCircle,LogOut,ShieldCheck} from 'lucide-react';
export default function AnalysisShell({children,internal,demo}:{children:ReactNode;internal:boolean;demo:boolean}){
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
    <a href="/analyze" aria-current={!demo?'page':undefined}><Link2 size={19}/>投稿を分析する</a>
    <a href={demo?'#analysis-history':'/analyze#analysis-history'}><History size={19}/>分析の履歴と結果</a>
    {internal&&<a href="/analyze/demo" aria-current={demo?'page':undefined}><PlayCircle size={19}/>録画用デモ</a>}
   </nav>
   <div className="analysis-sidebar-note"><ShieldCheck size={20}/><p>公開情報から、<br/>反応の中身を知る。</p></div>
   {internal&&<details className="analysis-admin-links"><summary>管理者メニュー</summary><a href="/admin/live-status">実分析の状態確認</a><a href="/admin/mock">開発用モック（架空データ）</a></details>}
  </aside>
  <div className="analysis-workspace-body">
   <header className="analysis-topbar"><span>ワークスペース <span aria-hidden="true"> / </span> <strong>{demo?'録画用デモ':'投稿分析'}</strong></span><div><span className="analysis-environment">{demo?'架空データ':'Instagram'}</span><button className="analysis-logout" onClick={()=>void logout()} disabled={leaving}><LogOut size={16}/>{leaving?'ログアウト中…':'ログアウト'}</button></div></header>
   {error&&<p className="error" role="alert">ログアウトできませんでした。もう一度お試しください。</p>}
   {children}
  </div>
 </div>;
}
