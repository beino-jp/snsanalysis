import {redirect} from 'next/navigation';
import {requireInternalAuth} from '@/server/auth';
import {latestLiveDiagnostic} from '@/server/live/diagnostics';
import LiveContinuation from '@/components/live-continuation';
import LiveRecovery from '@/components/live-recovery';
import LiveProfileQuotaRecovery from '@/components/live-profile-quota-recovery';
import LiveLikesRecovery from '@/components/live-likes-recovery';
export const dynamic='force-dynamic';
export default async function LiveStatus(){
 let owner:string;
 try{owner=await requireInternalAuth();}catch{redirect('/login');}
 const record=await latestLiveDiagnostic(owner);
 return <main className="live-page">
  <a href="/analyze">← 分析画面に戻る</a>
  <h1>実データ分析の状態確認</h1>
  <p>管理者用です。個別のユーザー情報やAPIキーは表示しません。状態の表示や更新だけでは分析を実行しません。</p>
  {!record?<p>このアカウントの分析記録はありません。</p>:<section className="panel live-card">
   <h2>直近の分析</h2>
   <p>作成日時：{new Date(record.createdAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})}</p>
   <p>記録ID：{record.id}</p><p>状態：{record.status}</p><p>取得段階の記録：{record.acquireState}</p>
   <p>今回の予約枠：{record.ceilingYen}円</p><p>確定した利用額：{record.actualYen===null?'未確定':`${record.actualYen}円`}</p>
   {record.recoveryState&&<p>再開の登録：{record.recoveryState==='confirmed'?'起動を確認済み':record.recoveryState==='requested'?'開始を確認中':'開始確認が必要（再操作しないでください）'}</p>}
   <dl>
    <dt>投稿・コメントの実行記録</dt><dd>{record.acquisitionRecords}件（実行ID保存 {record.acquisitionRunIds}件）</dd>
    <dt>プロフィールの実行記録</dt><dd>{record.profileRecords}件（実行ID保存 {record.profileRunIds}件）</dd>
    <dt>判定済み人数</dt><dd>{record.analyzedPeople}人</dd>
    <dt>未確定のAI応答</dt><dd>{record.pendingAiResponse?'あり':'なし'}</dd>
   </dl>
   {record.aiResponse&&<p>AI応答の終了状態：{record.aiResponse.finishReason==='unknown'?'以前の記録のため不明':record.aiResponse.finishReason} ／ 出力枠：{record.aiResponse.outputLimit??'未保存'}</p>}
   {record.analysisFinished&&<p><strong>分析は完了しています。</strong>過去の取得費用が未確認のため、予約枠を保持しています。結果は分析履歴から確認できます。</p>}
   <h3>保存済みの取得状況</h3>
   <p>取得済みの分析対象：{record.targetPeople??'不明'}人 ／ 保存済みプロフィール：{record.savedProfiles??'不明'}人</p>
   {record.failure&&<p>停止した段階：{record.failure.stage} ／ 理由コード：{record.failure.reason}</p>}
   {record.failureRecordedAt&&<p>停止記録の日時：{new Date(record.failureRecordedAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})}</p>}
   {record.failure?.provider&&<p>AI接続の診断：{record.failure.provider.category} ／ HTTP：{record.failure.provider.status??'応答なし'} ／ コード：{record.failure.provider.code??'未記録'} ／ 項目：{record.failure.provider.param??'未記録'}{record.failure.provider.requestId&&<> ／ リクエストID：{record.failure.provider.requestId}</>}</p>}
   {record.aiContinuation&&<p>AI続行の登録：{record.aiContinuation.dispatch} ／ 開始位置：{record.aiContinuation.index+1}人目</p>}
   {record.acquisitionRuns.length>0&&<>
    <h3>投稿・コメント・いいねの取得履歴</h3>
    {record.acquisitionRuns.map(run=><section key={run.batch} className="panel live-card" aria-label={`取得記録 ${run.batch}件目`}>
     <h4>{({post:'投稿',comments:'コメント',likes:'いいね',profiles:'プロフィール',unknown:'種類未確認'} as Record<string,string>)[run.step]}の取得</h4>
     <p>保存時の実行状態：{run.status} ／ 処理位置：{run.phase}</p>
     <p>取得先の件数：{run.datasetTotal??'未保存'} ／ 読み取り確認済み件数：{run.savedRecords??'未保存'}</p>
     <p>取得先から読み取った費用：{run.costUsd===null?'未確認':`${run.costUsd.toLocaleString('en-US',{maximumFractionDigits:6})} USD（精算前）`}</p>
     <p>外部保存先の削除：{run.cleanup==='deleted'?'確認済み':run.cleanup==='manual_cleanup_required'?'管理者確認が必要':run.cleanup==='pending'?'確認中':run.cleanup==='retained_for_recovery'?'取得結果を保持・確認待ち':'未保存'}</p>
     {run.reason!=='UNCLASSIFIED'&&<p>理由コード：{run.reason}</p>}
    </section>)}
   </>}
   {record.profileRuns.map(run=><div key={run.batch} className="panel live-card">
    <h4>プロフィール取得 {run.batch}件目</h4>
    <p>保存時の実行状態：{run.status} ／ 処理位置：{run.phase}</p>
    <p>取得先の件数：{run.datasetTotal??'未保存'} ／ 読み取り確認済み件数：{run.savedRecords??'未保存'}</p>
    {run.availableProfiles!==null&&run.unavailableProfiles!==null&&<p>プロフィール取得：{run.availableProfiles}人 ／ 取得不可・未返却：{run.unavailableProfiles}人</p>}
    <p>取得先から読み取った費用：{run.costUsd===null?'未確認':`${run.costUsd.toLocaleString('en-US',{maximumFractionDigits:6})} USD（精算前）`}</p>
    <p>外部保存先の削除：{run.cleanup==='deleted'?'確認済み':run.cleanup==='manual_cleanup_required'?'管理者確認が必要':run.cleanup==='pending'?'確認中':run.cleanup==='retained_for_recovery'?'保存処理の復旧待ち':'未保存'}</p>
    {run.reason!=='UNCLASSIFIED'&&<p>理由コード：{run.reason}</p>}
   </div>)}
   <p>古い記録で「未保存」「unknown」の項目は、失敗や0件を意味しません。保存されている情報だけを表示しています。表示と更新だけでは取得・再開は行いません。</p>
   <h3>処理段階の保存状態</h3>
   {record.operations.length?<ul>{record.operations.map(op=><li key={op.stage}>{op.stage}：{op.state}</li>)}</ul>:<p>処理段階の記録はありません。</p>}
   <p>実行の開始を記録してから外部APIを呼ぶ仕組みです。予約枠の解除や処理の再開は、保存状態と外部の実行状況を照合して判断します。</p>
  </section>}
  {record?.continuation&&<LiveContinuation id={record.id} plan={record.continuation}/>}
  {record?.canRecover&&<LiveRecovery id={record.id} sample={record.ceilingYen===700}/>}
  {record?.profileQuota&&<LiveProfileQuotaRecovery id={record.id} savedProfiles={record.profileQuota.savedProfiles}/>}
  {record?.likesRecovery&&<LiveLikesRecovery id={record.id} plan={record.likesRecovery}/>}
  {record&&(record.status==='completed'||record.analysisFinished)&&<section className="panel live-card" aria-label="保存データでの判定検証">
   <h2>保存データでの判定検証</h2>
   <p>取得先やAIへ接続せず、現在の年齢・性別の記述判定を保存入力に適用した比較です。更新だけで確認でき、結果の上書き・再分析・予約変更は行いません。正答率を示す検証ではありません。</p>
   {record.qualityReview?<>
    <p>対象：{record.qualityReview.people.toLocaleString('ja-JP')}人 ／ 本人のコメントを利用：{record.qualityReview.withComments}人</p>
    <dl><dt>性別の記述を確認</dt><dd>保存結果 {record.qualityReview.previousGender}人 → 現在の判定 {record.qualityReview.reviewedGender}人</dd><dt>年代の記述を確認</dt><dd>保存結果 {record.qualityReview.previousAge}人 → 現在の判定 {record.qualityReview.reviewedAge}人</dd><dt>いずれかの値が変わる対象</dt><dd>{record.qualityReview.changed}人</dd></dl>
    <p>入力の再検証用データは、この分析記録とともに作成から90日後の削除対象です。個別の本文・氏名・画像はこの画面には表示しません。</p>
   </>:<p>この結果には、再検証用の入力が残っていません。表示更新では不明人数を再判定できません。今後完了する分析から、入力の範囲内で再取得なしの判定検証に対応します。</p>}
  </section>}
 </main>;
}
