'use client';
import {useRef,useState} from 'react';
type Plan={review:string;people:number;savedProfiles:number;retryPeople:number;remainingProfiles:number;estimatedYen:number;unconfirmedCostCeilingUsd:number};
export default function LiveProfileQuotaRecovery({id,savedProfiles}:{id:string;savedProfiles:number}){
 const [plan,setPlan]=useState<Plan|null>(null),[busy,setBusy]=useState(false),[attempted,setAttempted]=useState(false),[error,setError]=useState('');const running=useRef(false);
 async function action(kind:'preview'|'start'){
  if(running.current||attempted)return;running.current=true;setBusy(true);setError('');if(kind==='start')setAttempted(true);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);let diagnostic='';
  try{
   const response=await fetch(`/api/live-analyses/${id}/quota-resume`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(kind==='preview'?{action:kind}:{action:kind,review:plan?.review}),signal:controller.signal});
   const data=await response.json() as Plan&{error?:string;diagnostic?:string};if(typeof data?.diagnostic==='string'&&/^[A-Z_]+:[A-Z_0-9]+$/.test(data.diagnostic))diagnostic=data.diagnostic;if(!response.ok)throw Error(data?.error??'状態を確認できませんでした。');
   if(kind==='preview'){
    if(!data||typeof data.review!=='string'||!/^[a-f0-9]{64}$/.test(data.review)||![data.people,data.savedProfiles,data.retryPeople,data.remainingProfiles,data.estimatedYen,data.unconfirmedCostCeilingUsd].every(n=>Number.isFinite(n)&&n>=0)||data.estimatedYen>3000)throw Error('再開情報を確認できませんでした。状態画面を更新してください。');
    setPlan(data);
   }else location.href='/analyze/history';
  }catch(e){setError(kind==='start'?`再開の受付を確認できませんでした。新しい分析を登録せず、履歴を確認してください。${diagnostic?` 確認コード：${diagnostic}`:''}`:e instanceof Error?e.message:'状態を確認できませんでした。');}
  finally{clearTimeout(timer);setBusy(false);running.current=false;}
 }
 return <section className="panel live-card" aria-label="Apify利用枠変更後の再開">
  <h2>Apifyの利用枠変更後に続きを処理する</h2>
  <p>保存済みプロフィール{savedProfiles.toLocaleString()}人分を保持します。まずApifyの有料利用枠と停止した時間帯の実行履歴を確認します。この確認だけでは取得やAI分析は始まりません。</p>
  {!plan?<button className="btn primary" type="button" disabled={busy} onClick={()=>void action('preview')}>{busy?'Apifyの状態を確認しています…':'Apifyの利用枠と実行履歴を確認'}</button>:<>
   <p>有料利用枠と、停止した時間帯にプロフィール取得の実行が残っていないことを確認しました。</p>
   <p>取得済みの対象{plan.people.toLocaleString()}人を使い、残り{plan.remainingProfiles.toLocaleString()}人のプロフィール確認とAI分析へ進みます。投稿・いいね・コメントと、保存済みプロフィールの取得は繰り返しません。</p>
   <p>開始を確認できなかった{plan.retryPeople}人分の費用は、最大{plan.unconfirmedCostCeilingUsd} USDを見込んで保持します。発生済み費用を含む見積もり上限は{plan.estimatedYen.toLocaleString()}円で、元の3,000円予約枠を使います。</p>
   <p>再開直前にも取得先の状態を照合します。取得先の実行履歴を手動で削除している場合は、開始せず管理者へお伝えください。</p>
   <button className="btn primary" type="button" disabled={busy||attempted} onClick={()=>void action('start')}>{busy?'再開を受け付けています…':attempted?'状態画面を更新してください':'保存済みデータを使って分析を再開'}</button>
  </>}
  {error&&<><p role="alert" className="error">{error}</p>{!attempted&&<p>照合で停止しており、プロフィールの追加取得・AI分析は開始していません。確認コードがある場合は、そのコードを管理者へお伝えください。</p>}</>}
 </section>;
}
