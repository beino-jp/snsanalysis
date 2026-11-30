'use client';
import {useRef,useState} from 'react';
export default function LiveContinuation({id,plan}:{id:string;plan:{kind?:'initial'|'readback'|'retry'|'ai'|'remaining';savedProfiles?:number;completedPeople?:number;retryCurrent?:boolean;retryPeople?:number;people:number;estimatedYen:number;ceilingYen:number;unconfirmedCostCeilingUsd:number;review:string}}){
 const started=useRef(false);
 const [attempted,setAttempted]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function proceed(){
  if(started.current)return;started.current=true;setAttempted(true);setBusy(true);
  try{const result=await fetch(`/api/live-analyses/${id}/continue`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({review:plan.review})});if(!result.ok)throw Error('続行の開始を確認できませんでした。再操作せず、この画面を更新してください。');location.href='/analyze/history';}
  catch(e){setError(e instanceof Error?e.message:'状態を確認してください。');setBusy(false);}
 }
 return <section className="panel live-card">
  <h2>取得済みの対象から続きを処理する</h2>
  {plan.kind==='readback'&&<p>保存済みのプロフィール{plan.savedProfiles?.toLocaleString()}人分を保持し、保存が止まった取得結果を読み直します。その取得を最初からやり直すことはありません。</p>}
  {plan.kind==='retry'&&<p>保存済みのプロフィール{plan.savedProfiles?.toLocaleString()}人分を保持します。保存前に削除された取得結果は読み直せないため、失敗した組の{plan.retryPeople}人だけを一度再確認し、残りの処理へ進みます。その費用も下の見積もりに含みます。</p>}
  {plan.kind==='remaining'&&<p>CPU上限への対応を反映した処理で、保存済みプロフィール{plan.savedProfiles?.toLocaleString()}人分と判定済み{plan.completedPeople?.toLocaleString()}人分を保持し、残り{(plan.people-(plan.completedPeople??0)).toLocaleString()}人だけを続けます。完了済みの工程は呼び出しません。</p>}
  {plan.kind==='ai'&&<p>プロフィールの取得は完了しています。保存済み{plan.savedProfiles?.toLocaleString()}人分と判定済み{plan.completedPeople?.toLocaleString()}人の結果を保持し、未完了のAI分析から続けます。{plan.retryCurrent?'途中で止まった人は、簡潔な出力形式と広げた出力枠で一度再処理します。':'前の応答は再処理せず不明として残し、次の人へ進みます。'}</p>}
  <p>保存済みの{plan.people.toLocaleString()}人が対象です。投稿・いいね・コメントの取得は繰り返さず、{(plan.kind==='ai'||plan.kind==='remaining')?'残りのAI分析へ進みます。':'プロフィールを20人ずつ確認してからAI分析へ進みます。'}</p>
  <p>失敗した取得の費用も含めた見積もり上限：{plan.estimatedYen.toLocaleString()}円。既存の{plan.ceilingYen.toLocaleString()}円の予約枠を使い、予約を追加しません。</p>
  {plan.unconfirmedCostCeilingUsd>0&&<p>前回のプロフィール取得費用は未確認のため、設定済み上限の{plan.unconfirmedCostCeilingUsd} USDを見込んでいます。費用が照合できるまでは、分析完了後も予約枠を保持します。</p>}
  <p>根拠のテキスト量は減らしません。今回の費用枠に収まる入力サイズか、AIを始める前に確認します。超える場合は保存済み情報を残して停止します。</p>
  <button type="button" className="btn primary" disabled={attempted} onClick={()=>void proceed()}>{busy?'続行を確認しています…':attempted?'画面を更新して状態を確認してください':'取得済みの対象から分析を続ける'}</button>
  {error&&<p className="error" role="alert">{error}</p>}
 </section>;
}
