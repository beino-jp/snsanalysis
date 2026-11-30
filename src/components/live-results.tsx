'use client';
import {useState} from 'react';
import {Heart,MessageCircle,Users,Compass} from 'lucide-react';
import type {LiveView} from '../server/live/view';
type Report=NonNullable<LiveView['report']>;
const ratio=(count:number,total:number)=>total?`${(count/total*100).toFixed(1)}%`:'—';
const known=(counts:Record<string,number>)=>Object.entries(counts).reduce((sum,[label,count])=>sum+(label==='不明'?0:count),0);
function Distribution({title,counts,total}:{title:string;counts:Record<string,number>;total:number}){
 return <section className="live-distribution" aria-label={title}>
  <div className="live-demographic-heading"><h4>{title}</h4><span>本人の記述で確認 {known(counts)} / {total}人</span></div>
  <ul className="live-count-list">{Object.entries(counts).map(([label,count])=><li key={label} className={label==='不明'?'is-unknown':''}>
   <span>{label}</span><span className="live-count-value"><strong>{count}人</strong><small>{ratio(count,total)}</small></span>
   <span className="live-count-bar" aria-hidden="true"><span style={{width:`${total?Math.min(100,count/total*100):0}%`}}/></span>
  </li>)}</ul>
  {!total&&<p className="form-hint">集計できる対象者はいません。</p>}
 </section>;
}
export default function LiveResults({report,actualYen}:{report:Report;actualYen:number|null}){
 const [selection,setSelection]=useState<'all'|'likes'|'comments'>('all');
 const scope=report.cohorts&&selection!=='all'?selection:'all';
 const data=scope==='all'?report:report.cohorts![scope];
 const total=data.analyzedPeople,campaign=data.campaign;
 const ages=['10代','20代','30代','40代','50代','60代以上','不明'];
 const criteria=<div className="live-campaign-table-wrap"><table className="live-campaign-table"><thead><tr><th>案件の条件</th><th>根拠あり</th><th>条件と異なる</th><th>判断できない</th></tr></thead><tbody>{campaign?.criteria.map(c=><tr key={c.id}><th scope="row">{c.label}<small>{c.requirement}</small></th><td><strong>{c.matched}人</strong><small>{ratio(c.matched,total)}</small></td><td>{c.notMatched}人</td><td>{c.unknown}人</td></tr>)}</tbody></table></div>;
 return <section className="live-results" aria-label="分析結果">
  <div className="live-result-heading"><h3>分析結果</h3><span className="live-complete-badge">分析完了</span></div>
  <div className="live-post-totals" aria-label="投稿に表示された反応数"><span><Heart size={17}/>表示いいね <strong>{report.displayedLikes.toLocaleString()}件</strong></span><span><MessageCircle size={17}/>表示コメント <strong>{report.displayedComments.toLocaleString()}件</strong></span><small>取得時点の数値</small></div>
  {report.aiQuality&&report.aiQuality.incomplete>0&&<p className="form-hint" aria-label="AI応答の確認結果">AIの有効な応答を確認できなかった{report.aiQuality.incomplete}人は、性別・年代・関心・案件との接点を不明として集計しています。</p>}
  {report.profileCoverage&&<p className="form-hint" aria-label="全体のプロフィール取得結果">全体のプロフィール取得：{report.profileCoverage.received.toLocaleString()}人 ／ 未取得：{report.profileCoverage.unavailable.toLocaleString()}人。未取得の人も分析対象に含め、属性・関心は不明として集計します。</p>}
  {report.engagement&&report.cohorts?<>
   <div className="live-engagement-summary" aria-label="反応ユーザーの内訳">
    <div><Heart size={18}/><span>いいねから分析</span><strong>{report.engagement.identifiedLikers}人</strong></div>
    <div><MessageCircle size={18}/><span>コメントから分析</span><strong>{report.engagement.commentPeople}人</strong></div>
    <div><Users size={18}/><span>両方にいる人</span><strong>{report.engagement.bothPeople}人</strong></div>
   </div>
   <p className="form-hint">両方にいる人は、全体では1人として数えます。投稿者本人は除いています。</p>
   <div className="live-acquisition-coverage" aria-label="今回の取得範囲"><strong>今回確認できた範囲</strong><span>いいね一覧 {report.engagement.likerRecords}人 / 表示 {report.displayedLikes.toLocaleString()}件（{ratio(report.engagement.likerRecords,report.displayedLikes)}）</span><span>コメント {report.commentRecords}件 / 表示 {report.displayedComments.toLocaleString()}件（{ratio(report.commentRecords,report.displayedComments)}）</span><small>いいね一覧は最大{(report.engagement.likerLimit??20).toLocaleString()}人まで。取得先の制限により少なくなる場合があり、投稿全体を代表する標本ではありません。</small></div>
   {report.engagement.likersStatus==='empty_or_unavailable'&&<p className="demo-banner">今回の取得では、いいねした人の一覧を取得できませんでした。「いいねした人が0人」という意味ではありません。</p>}
   {report.engagement.unidentifiedLikers>0&&<p className="form-hint">一覧のうち{report.engagement.unidentifiedLikers}人はユーザー名を確認できず、プロフィール分析には含めていません。</p>}
   <div className="live-audience-filters" role="group" aria-label="分析する反応の種類">
    {([['all','全体（重複を除く）',report.analyzedPeople],['likes','いいねした人',report.cohorts.likes.analyzedPeople],['comments','コメントした人',report.cohorts.comments.analyzedPeople]] as const).map(([key,label,count])=><button type="button" key={key} aria-pressed={scope===key} onClick={()=>setSelection(key)}>{label}<span>{count}人</span></button>)}
   </div>
  </>:<p className="demo-banner">この結果はコメントした人のみの分析です。いいねした人の一覧は未取得です。投稿全体や、いいねした人全体を代表する結果ではありません。</p>}
  <dl className="live-summary-grid">
   <div><dt>分析対象</dt><dd>{total}<span>人</span></dd></div>
   <div><dt>性別を確認できた人</dt><dd>{known(data.gender)}<span> / {total}人</span></dd></div>
   <div><dt>年代を確認できた人</dt><dd>{known(data.age)}<span> / {total}人</span></dd></div>
  </dl>
  <h3>性別・年代</h3>
  <p className="form-hint">割合の分母は、選択中の分析対象{total}人です。非公開{data.privatePeople}人、判定材料が不足{data.insufficientPeople}人も含みます。本人の記述がない項目は「不明」とし、名前や写真から推測しません。</p>
  <div className="live-distribution-grid"><Distribution title="性別" counts={data.gender} total={total}/><Distribution title="年代" counts={data.age} total={total}/></div>
  {data.genderAge&&<details className="live-demographic-cross"><summary>性別 × 年代の内訳を見る</summary><div className="live-campaign-table-wrap"><table className="live-campaign-table"><thead><tr><th>性別</th>{ages.map(age=><th key={age}>{age}</th>)}</tr></thead><tbody>{['女性','男性','不明'].map(gender=><tr key={gender}><th scope="row">{gender}</th>{ages.map(age=><td key={age}>{data.genderAge!.find(cell=>cell.gender===gender&&cell.age===age)?.count??0}人</td>)}</tr>)}</tbody></table></div><p className="form-hint">選択中の対象{total}人を、同じ人の性別と年代で集計しています。不明を含みます。</p></details>}
  {campaign&&<section className="live-campaign-result" aria-label="案件との接点">
   <div className="live-result-heading"><h3>案件との接点</h3><span className="live-complete-badge">{campaign.basis==='ai'?'案件要件に沿った分析':'案件別評価は未実施'}</span></div>
   {campaign.basis==='saved_findings'?<>
    <p>{campaign.matchedPeople>0?<>保存済みの関心判定では、<strong>{campaign.matchedPeople}人</strong>に今回の案件との接点がありました。</>:<>この保存済み結果には、案件条件ごとのAI判定がありません。性別・年代・普段の関心は、この画面で確認できます。</>}</p>
    <p className="form-hint">案件別の評価をしていないことと、対象者に関心がないことは別です。過去365日の滑走体験など、保存されていない情報は判断できません。</p>
    <details><summary>保存済み情報から照合できる条件を見る</summary>{criteria}</details>
   </>:<>
    <h4>{campaign.matchedPeople>0?'案件との接点がある反応を確認':'案件との接点を判断する材料が不足'}</h4>
    <p>{campaign.matchedPeople>0?<><strong>{campaign.matchedPeople}人 / {total}人</strong> に、案件の条件のいずれかに合う公開記述がありました。</>:<>今回の取得範囲では、案件の条件に合う公開記述を確認できませんでした。</>}</p>
    {criteria}
    <p className="form-hint">条件に合う情報がない人を「関心がない」とは判断しません。複数条件に合う人も、上の人数では1人として数えます。</p>
   </>}
   <p className="form-hint">反応した一部の人の情報から、広告全体の成功・失敗、実際の来場・購買は判定できません。</p>
   <details><summary>{campaign.basis==='ai'?'分析に使った案件の要件':'照合する案件の要件'}</summary><p>{campaign.brief}</p></details>
  </section>}
  <div className="live-interest-heading"><Compass size={21}/><h3>主な関心・ライフスタイル</h3></div>
  <div className="live-interest-coverage">{data.interestPeople>0?<p><strong>{total}人中 {data.interestPeople}人</strong> の公開プロフィールや投稿から、趣味・関心が分かりました。</p>:<p>関心を判断できる公開情報は見つかりませんでした。</p>}{total>data.interestPeople&&<p>{data.interestPeople>0?'残りの':''}{total-data.interestPeople}人は、公開情報だけでは判断できません。</p>}</div>
  <p className="form-hint">普段の趣味や活動であり、この投稿への好意や購入意向とは区別します。同じ人が複数の分野に入ることがあります。</p>
  {data.interestGroups?.length?<div className="live-interest-groups">{data.interestGroups.map(group=><section className="live-interest-group" key={group.label} aria-label={group.label}><div><h4>{group.label}</h4><strong>{group.count}<small>人</small></strong></div><details><summary>具体的な関心を見る</summary><ul>{group.interests.map(({label,count})=><li key={label}><span>{label}</span><strong>{count}人</strong></li>)}</ul></details></section>)}</div>:data.interests.length?<ul className="live-interest-list">{data.interests.map(({label,count})=><li key={label}><span>{label}</span><strong>{count}人</strong></li>)}</ul>:null}
  <details className="live-source-details"><summary>取得範囲・公開情報の充足度</summary>
   <dl className="live-coverage-grid">{[['性別',known(data.gender)],['年代',known(data.age)],['関心',data.interestPeople]].map(([label,count])=><div key={label}><dt>{label}の根拠あり</dt><dd><strong>{count}</strong><span> / {total}人</span></dd></div>)}</dl>
   <p className="form-hint">{report.scopeMode==='available_likes'?'いいね最大1,000人・コメント最大20件・プロフィール最大1,020人。':report.engagement?'この保存済み結果はいいね最大20人・コメント最大20件・プロフィール最大40人。':'この保存済み結果はコメント最大20件・プロフィール最大20人。'}返信は対象外です。プロフィール取得に含まれた投稿の本文だけを使い、過去365日の投稿を網羅した調査ではありません。</p>
   {report.ai&&<p className="form-hint">{report.ai.calls>0?`AI分析：OpenAI / ${report.ai.model}。公開情報のない人にはAI判定を行いません。`:'この分析ではOpenAIによる判定を行っていません。'}</p>}
   <p className="form-hint">リーチ・保存・シェア・来場・購買の実績は、この公開投稿の反応ユーザー分析では取得していません。</p>
  </details>
 </section>;
}
