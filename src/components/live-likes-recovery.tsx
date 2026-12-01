'use client';
import {useRef,useState} from 'react';
import type {likesRecoveryPlan} from '../server/live/likes-recovery';
export default function LiveLikesRecovery({id,plan}:{id:string;plan:ReturnType<typeof likesRecoveryPlan>}){
 const attempted=useRef(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function resume(){
  if(attempted.current)return;attempted.current=true;setBusy(true);
  try{
   const response=await fetch(`/api/live-analyses/${id}/likes-resume`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({review:plan.review})});
   const body=await response.json() as {id?:unknown;error?:unknown;diagnostic?:unknown}|null;if(!response.ok)throw Error((typeof body?.error==='string'?body.error:'再開の確認が必要です。再操作せず状態画面を更新してください。')+(typeof body?.diagnostic==='string'?` 確認コード：${body.diagnostic}`:''));
   if(body?.id!==id)throw Error('再開の受付を確認できませんでした。再操作せず状態画面を更新してください。');
   location.href='/analyze/history';
  }catch(e){setError(e instanceof Error?e.message:'再開の確認が必要です。再操作せず状態画面を更新してください。');setBusy(false);}
 }
 return <section className="panel live-card live-likes-recovery" aria-label="いいね取得の復旧">
  <h2>保存済みの投稿・コメントを使い、いいね取得から続ける</h2>
  <p>投稿とコメント{plan.savedCommentPeople.toLocaleString()}人の保存済み情報を保持します。読み取り前に削除されたいいねの結果は復元できないため、いいねだけを最大1,000人まで一度再取得し、プロフィール確認・AI分析へ進みます。</p>
  <p><strong>この操作で、いいねの再取得費用が発生します。</strong>重複を除く分析対象は最大{plan.maxPeople.toLocaleString()}人です。元の処理が終了し、前回の取得結果が削除済みであることを開始前に照合します。</p>
  <p>前回の未確認費用は上限{plan.unconfirmedCostCeilingUsd} USDを含めて見込みます。再取得・プロフィール・AIまで含めた見積もり上限は{plan.estimatedYen.toLocaleString()}円。既存の{plan.ceilingYen.toLocaleString()}円の予約枠を使い、予約を追加しません。費用の照合が済むまで予約枠は保持します。</p>
  <p>元の案件要件と根拠のテキスト量は変えません。AIへの入力が今回の枠に収まるかを確認し、収まらない場合は保存情報を残して停止します。</p>
  <button type="button" className="btn primary" disabled={attempted.current} onClick={()=>void resume()}>{busy?'終了・削除状況と再開を確認しています…':attempted.current?'画面を更新して状態を確認してください':'投稿・コメントを保持して、いいねだけ再取得し続ける'}</button>
  {error&&<p className="error" role="alert">{error}</p>}
 </section>;
}
