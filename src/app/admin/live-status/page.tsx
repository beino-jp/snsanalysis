import {redirect} from 'next/navigation';
import {requireInternalAuth} from '@/server/auth';
import {latestLiveDiagnostic} from '@/server/live/diagnostics';
import LiveRecovery from '@/components/live-recovery';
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
   <h3>処理段階の保存状態</h3>
   {record.operations.length?<ul>{record.operations.map(op=><li key={op.stage}>{op.stage}：{op.state}</li>)}</ul>:<p>処理段階の記録はありません。</p>}
   <p>実行の開始を記録してから外部APIを呼ぶ仕組みです。予約枠の解除や処理の再開は、保存状態と外部の実行状況を照合して判断します。</p>
  </section>}
  {record?.canRecover&&<LiveRecovery id={record.id}/>}
 </main>;
}
