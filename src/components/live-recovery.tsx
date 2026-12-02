'use client';
import {useState} from 'react';
export default function LiveRecovery({id,sample=false}:{id:string;sample?:boolean}){
 const [attempted,setAttempted]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function recover(){
  if(attempted)return;
  setAttempted(true);setBusy(true);setError('');
  try{
   const response=await fetch(`/api/live-analyses/${id}/recover`,{method:'POST'});
   if(!response.ok)throw Error('再開を確認できませんでした。画面を更新して状態を確認してください。予約枠は維持されています。');
   location.href='/analyze';
  }catch(e){setError(e instanceof Error?e.message:'状態確認画面を更新してください。');setBusy(false);}
 }
 return <section className="panel live-card">
  <h2>開始前に停止した分析の再開</h2>
  {sample?<p>いいね取得の開始前に停止しました。保存済みの案件条件を引き継ぎ、いいね最大180人・コメント最大20件を対象に、同じ700円の予約枠で再開します。</p>:<><p>保存状態から、外部の取得とAI分析が始まる前の停止を確認しました。古い処理が終了済みかも確認してから、修正済みの処理で再開します。</p>
  <p>登録済みの同じ投稿が対象です。コメント最大20件・プロフィール最大20人。既存の300円の予約枠を使い、予約枠は追加しません。</p></>}
  <button className="btn primary" type="button" disabled={attempted} onClick={()=>void recover()}>{busy?'再開を確認しています…':attempted?'画面を更新して状態を確認してください':'同じ分析を再開する'}</button>
  {error&&<p className="error" role="alert">{error}</p>}
 </section>;
}
