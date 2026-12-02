import {Check,Loader2,AlertCircle} from 'lucide-react';
export const analysisStages=[
 {status:'queued',label:'準備中',short:'受付',description:'分析を受け付けました。取得の準備をしています。'},
 {status:'acquiring',label:'投稿・反応ユーザーを取得中',short:'反応の取得',description:'投稿と、今回の対象範囲で取得できる反応ユーザーを確認しています。'},
 {status:'profiles',label:'公開プロフィールを確認中',short:'公開情報の確認',description:'いいね・コメントをした人の公開プロフィールを確認しています。'},
 {status:'analyzing',label:'属性・関心を分析中',short:'分析',description:'公開記述をもとに、属性・関心と広告案件の条件との接点を整理しています。'},
 {status:'completed',label:'分析完了',short:'結果',description:'結果を確認できます。不明や非公開の人も対象人数に含まれます。'},
] as const;
export function statusLabel(status:string){return analysisStages.find(s=>s.status===status)?.label??({cancel_check_required:'停止状況の確認が必要',cancelling:'停止処理中',cancelled:'停止済み',manual_check_required:'管理者の確認が必要',budget_stopped:'管理者の確認が必要'}[status]??'状態を確認中');}
export default function AnalysisProgress({status,error,progress,profileProgress}:{status:string;error:string|null;progress?:{completed:number;total:number};profileProgress?:{completed:number;total:number}}){
 const index=analysisStages.findIndex(stage=>stage.status===status);
 if(status==='cancel_check_required')return <div className="analysis-progress is-stopped"><strong role="status">{statusLabel(status)}</strong><p>停止を受け付けました。実行中だった処理の状況を管理者にご確認ください。</p></div>;
 if(status==='cancelled'||status==='cancelling')return <div className="analysis-progress"><strong role="status">{statusLabel(status)}</strong><p>{status==='cancelled'?'分析を停止しました。':'停止を受け付けました。実行中の処理の終了を確認しています。'}</p></div>;
 const stopped=['manual_check_required','budget_stopped'].includes(status);
 return <div className={`analysis-progress ${stopped?'is-stopped':''} ${status==='completed'?'is-completed':''}`}>
  <div className="analysis-progress-heading">{stopped?<AlertCircle size={22}/>:status==='completed'?<Check size={22}/>:<Loader2 className="spin" size={22}/>}<strong role="status" aria-live="polite">{statusLabel(status)}</strong></div>
  {index>=0&&status!=='completed'&&<ol aria-label="分析の工程">{analysisStages.map((stage,i)=><li key={stage.status} className={i<index?'is-done':i===index?'is-current':''} aria-current={i===index?'step':undefined}><span>{i<index?<Check size={14}/>:i+1}</span>{stage.short}</li>)}</ol>}
  {error?<p role="alert">{error}</p>:status!=='completed'&&<p>{stopped?'処理は停止しています。同じ分析を登録し直さず、分析日時とこの画面を管理者へお伝えください。':analysisStages[index]?.description??'最新の状態を履歴から確認してください。'}</p>}
  {status==='profiles'&&profileProgress&&<div className="analysis-people-progress"><span>プロフィール取得 <strong>{profileProgress.completed.toLocaleString()} / {profileProgress.total.toLocaleString()}人</strong>（非公開を含む）</span><progress aria-label="プロフィール取得の進み具合" max={profileProgress.total} value={profileProgress.completed}/></div>}
  {status==='analyzing'&&progress&&<div className="analysis-people-progress"><span><strong>{progress.completed.toLocaleString()} / {progress.total.toLocaleString()}人</strong> の判定が完了</span><progress aria-label="ユーザー判定の進み具合" max={progress.total} value={progress.completed}/></div>}
  {!stopped&&index>=0&&status!=='completed'&&<p className="form-hint">この画面を閉じても処理は続きます。後で「分析履歴」から確認できます。</p>}
 </div>;
}
