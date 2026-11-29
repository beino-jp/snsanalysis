import type {LiveView} from '../server/live/view';
type Report=NonNullable<LiveView['report']>;
const ratio=(count:number,total:number)=>total?`${(count/total*100).toFixed(1)}%`:'—';
function Distribution({title,counts,total}:{title:string;counts:Record<string,number>;total:number}){
 return <section className="live-distribution" aria-label={title}>
  <h4>{title}</h4>
  <ul className="live-count-list">{Object.entries(counts).map(([label,count])=><li key={label}>
   <span>{label}</span><span className="live-count-value"><strong>{count}人</strong><small>{ratio(count,total)}</small></span>
   <span className="live-count-bar" aria-hidden="true"><span style={{width:`${total?Math.min(100,count/total*100):0}%`}}/></span>
  </li>)}</ul>
  {!total&&<p className="form-hint">集計できる対象者はいません。</p>}
 </section>;
}
export default function LiveResults({report,actualYen,demo=false}:{report:Report;actualYen:number|null;demo?:boolean}){
 const total=report.analyzedPeople;
 const known=(counts:Record<string,number>)=>Object.entries(counts).reduce((sum,[label,count])=>sum+(label==='不明'?0:count),0);
 return <section className="live-results" aria-label="分析結果">
  <div className="live-result-heading"><h3>{demo?'分析結果（架空データ）':'分析結果'}</h3><span className="live-complete-badge">{demo?'デモ完了':'分析完了'}</span></div>
  <dl className="live-summary-grid">
   <div><dt>分析対象</dt><dd>{total}<span>人</span></dd></div>
   <div><dt>非公開アカウント</dt><dd>{report.privatePeople}<span>人</span></dd></div>
   <div><dt>判定材料が不足</dt><dd>{report.insufficientPeople}<span>人</span></dd></div>
  </dl>
  <p className="demo-banner">取得したコメントの一部を対象にした分析です。投稿全体や、いいねした人全体を代表する結果ではありません。</p>
  <h3>公開情報で分かった範囲</h3>
  <p className="form-hint">本人の公開記述に根拠があった人数です。不明や非公開の人も分母に含めています。</p>
  <dl className="live-coverage-grid">{[['性別',known(report.gender)],['年代',known(report.age)],['関心',report.interestPeople]].map(([label,count])=><div key={label}>
   <dt>{label}の根拠あり</dt><dd><strong>{count}</strong><span> / {total}人</span></dd>
  </div>)}</dl>
  <h3>性別・年代</h3>
  <p className="form-hint">割合の分母は分析対象{total}人です。自己記述がない場合や、非公開の場合は「不明」です。</p>
  <div className="live-distribution-grid"><Distribution title="性別" counts={report.gender} total={total}/><Distribution title="年代" counts={report.age} total={total}/></div>
  <h3>根拠が得られた関心</h3>
  <p>{total}人中 <strong>{report.interestPeople}人</strong> に、関心を裏付ける公開記述がありました。</p>
  <p className="form-hint">同じ人が複数の関心を持つ場合は、それぞれの項目で数えます。</p>
  {report.interests.length?<ul className="live-interest-list">{report.interests.map(({label,count})=><li key={label}><span>{label}</span><strong>{count}人</strong></li>)}</ul>:<p>関心を判断できる公開情報が不足しています。</p>}
  <details className="live-source-details"><summary>取得範囲と投稿の数値</summary>
   <dl>
    <div><dt>投稿の表示いいね数</dt><dd>{report.displayedLikes.toLocaleString()}件</dd></div>
    <div><dt>投稿の表示コメント数</dt><dd>{report.displayedComments.toLocaleString()}件</dd></div>
    <div><dt>取得したコメント</dt><dd>{report.commentRecords}件・{report.uniqueCommenters}人</dd></div>
    <div><dt>投稿者本人を除いた分析対象</dt><dd>{total}人</dd></div>
   </dl>
   <p className="form-hint">コメント最大20件・プロフィール最大20人の限定検証です。返信と、いいねした人の一覧は対象に含みません。取得数はサービス側の制限などで少なくなる場合があります。</p>
  </details>
  <div className="live-result-cost"><span>今回の利用額（円換算目安）</span><strong>{actualYen===null?'確認中':`${actualYen}円`}</strong><p className="form-hint">各サービスの実際の請求額とは異なる場合があります。</p></div>
 </section>;
}
