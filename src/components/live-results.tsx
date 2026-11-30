'use client';
import {useState} from 'react';
import {Heart,MessageCircle,Users,Compass} from 'lucide-react';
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
export default function LiveResults({report,actualYen}:{report:Report;actualYen:number|null}){
 const [selection,setSelection]=useState<'all'|'likes'|'comments'>('all');
 const scope=report.cohorts&&selection!=='all'?selection:'all';
 const data=scope==='all'?report:report.cohorts![scope];
 const total=data.analyzedPeople,known=(counts:Record<string,number>)=>Object.entries(counts).reduce((sum,[label,count])=>sum+(label==='不明'?0:count),0);
 return <section className="live-results" aria-label="分析結果">
  <div className="live-result-heading"><h3>分析結果</h3><span className="live-complete-badge">分析完了</span></div>
  {report.engagement&&report.cohorts?<>
   <div className="live-engagement-summary" aria-label="反応ユーザーの内訳">
    <div><Heart size={18}/><span>いいねから分析</span><strong>{report.engagement.identifiedLikers}人</strong></div>
    <div><MessageCircle size={18}/><span>コメントから分析</span><strong>{report.engagement.commentPeople}人</strong></div>
    <div><Users size={18}/><span>両方にいる人</span><strong>{report.engagement.bothPeople}人</strong></div>
   </div>
   <p className="form-hint">両方にいる人は、全体では1人として数えます。投稿者本人は除いています。</p>
   {report.engagement.likersStatus==='empty_or_unavailable'&&<p className="demo-banner">今回の取得では、いいねした人の一覧を取得できませんでした。「いいねした人が0人」という意味ではありません。</p>}
   {report.engagement.unidentifiedLikers>0&&<p className="form-hint">いいねの取得結果のうち{report.engagement.unidentifiedLikers}人はユーザー名を確認できず、プロフィール分析には含めていません。</p>}
   <div className="live-audience-filters" role="group" aria-label="分析する反応の種類">
    {([['all','全体（重複を除く）',report.analyzedPeople],['likes','いいねした人',report.cohorts.likes.analyzedPeople],['comments','コメントした人',report.cohorts.comments.analyzedPeople]] as const).map(([key,label,count])=><button type="button" key={key} aria-pressed={scope===key} onClick={()=>setSelection(key)}>{label}<span>{count}人</span></button>)}
   </div>
  </>:<p className="demo-banner">この結果はコメントした人のみの分析です。いいねした人の一覧は未取得です。投稿全体や、いいねした人全体を代表する結果ではありません。</p>}
  {data.campaign&&<section className="live-campaign-result" aria-label="案件との接点">
   <div className="live-result-heading"><h3>今回の案件に届いている？</h3><span className="live-complete-badge">{data.campaign.basis==='ai'?'案件要件に沿った分析':'保存済み結果からの照合'}</span></div>
   <h4>{data.campaign.matchedPeople>0?'案件との接点がある反応を確認':'案件との接点を判断する材料が不足'}</h4>
   <p>{data.campaign.matchedPeople>0?<><strong>{data.campaign.matchedPeople}人 / {total}人</strong> に、案件の条件のいずれかに合う公開記述がありました。</>:<>今回の取得範囲では、案件の条件に合う公開記述を確認できませんでした。</>}</p>
   <p className="form-hint">条件に合う情報がない人を「関心がない」とは判断しません。反応した一部の人の情報だけでは、広告全体の成功・失敗、実際の来場・購買は判定できません。</p>
   <div className="live-campaign-criteria">{data.campaign.criteria.map(c=><section key={c.id} aria-label={c.label}>
    <h4>{c.label}</h4><p className="form-hint">{c.requirement}</p>
    <dl><div><dt>条件に合う根拠あり</dt><dd>{c.matched}人 <small>{ratio(c.matched,total)}</small></dd></div><div><dt>明示的に条件と異なる</dt><dd>{c.notMatched}人</dd></div><div><dt>判断できない</dt><dd>{c.unknown}人</dd></div></dl>
   </section>)}</div>
   <p className="form-hint">複数条件に合う人も、上の人数では1人として数えます。分母は選択中の対象{total}人です。</p>
   {data.campaign.basis==='saved_findings'&&<p className="demo-banner">この分析は案件別の判定を追加する前に開始されたものです。保存済みの関心判定だけを今回のアイススケート要件と照合しています。日付付きの滑走体験など、保存されていない情報は不明です。再取得・AIの再実行は行いません。</p>}
   <details><summary>分析に使った案件の要件</summary><p>{data.campaign.brief}</p></details>
  </section>}
  {report.ai&&<p className="form-hint">{report.ai.calls>0?`AI分析：OpenAI / ${report.ai.model}。公開情報のない人にはAI判定を行いません。`:'公開情報のある本文がなかったため、この分析ではOpenAIによる判定を行っていません。'}</p>}
  <dl className="live-summary-grid">
   <div><dt>分析対象</dt><dd>{total}<span>人</span></dd></div>
   <div><dt>非公開アカウント</dt><dd>{data.privatePeople}<span>人</span></dd></div>
   <div><dt>判定材料が不足</dt><dd>{data.insufficientPeople}<span>人</span></dd></div>
  </dl>
  {report.engagement&&<p className="form-hint">取得できた一部の反応ユーザーを対象にした結果です。投稿のすべての反応や閲覧者を代表するものではありません。</p>}
  <h3>公開情報で分かった範囲</h3>
  <p className="form-hint">本人の公開記述に根拠があった人数です。不明や非公開の人も分母に含めています。</p>
  <dl className="live-coverage-grid">{[['性別',known(data.gender)],['年代',known(data.age)],['関心',data.interestPeople]].map(([label,count])=><div key={label}>
   <dt>{label}の根拠あり</dt><dd><strong>{count}</strong><span> / {total}人</span></dd>
  </div>)}</dl>
  <h3>性別・年代</h3>
  <p className="form-hint">割合の分母は、選択中の分析対象{total}人です。自己記述がない場合や、非公開の場合は「不明」です。</p>
  <div className="live-distribution-grid"><Distribution title="性別" counts={data.gender} total={total}/><Distribution title="年代" counts={data.age} total={total}/></div>
  <div className="live-interest-heading"><Compass size={21}/><h3>どんなことに関心がある人？</h3></div>
  <div className="live-interest-coverage">{data.interestPeople>0?<p><strong>{total}人中 {data.interestPeople}人</strong> の公開プロフィールや投稿から、趣味・関心が分かりました。</p>:<p>関心を判断できる公開情報は見つかりませんでした。</p>}{total>data.interestPeople&&<p>{data.interestPeople>0?'残りの':''}{total-data.interestPeople}人は、公開情報だけでは判断できません。</p>}</div>
  <p className="form-hint">普段の趣味や活動をまとめています。この投稿への好意や、商品を買いたい気持ちを示すものではありません。</p>
  {data.interestGroups?.length?<div className="live-interest-groups">{data.interestGroups.map(group=><section className="live-interest-group" key={group.label} aria-label={group.label}>
   <div><h4>{group.label}</h4><strong>{group.count}<small>人</small></strong></div>
   <p className="form-hint">この分野の関心が分かった人</p>
   <details><summary>具体的な関心を見る</summary><ul>{group.interests.map(({label,count})=><li key={label}><span>{label}</span><strong>{count}人</strong></li>)}</ul></details>
  </section>)}</div>:data.interests.length?<ul className="live-interest-list">{data.interests.map(({label,count})=><li key={label}><span>{label}</span><strong>{count}人</strong></li>)}</ul>:<p>関心を判断できる公開情報が不足しています。</p>}
  {data.interestPeople>0&&<p className="form-hint">同じ人が複数の分野に入ることがあります。同じ分野に関心が複数あっても、その分野では1人として数えます。</p>}
  <details className="live-source-details"><summary>取得範囲と投稿の数値</summary>
   <dl>
    <div><dt>投稿の表示いいね数</dt><dd>{report.displayedLikes.toLocaleString()}件</dd></div>
    <div><dt>投稿の表示コメント数</dt><dd>{report.displayedComments.toLocaleString()}件</dd></div>
    <div><dt>取得したコメント</dt><dd>{report.commentRecords}件・{report.uniqueCommenters}人</dd></div>
    {report.engagement&&<div><dt>取得したいいねユーザー</dt><dd>{report.engagement.likerRecords}人</dd></div>}
    <div><dt>投稿者本人を除いた全分析対象</dt><dd>{report.analyzedPeople}人</dd></div>
   </dl>
   <p className="form-hint">{report.engagement?'コメント最大20件・いいね最大20人・プロフィール最大40人。返信は対象外です。':'この保存済み結果はコメント最大20件・プロフィール最大20人の範囲です。返信と、いいねした人の一覧は含みません。'} 取得数はサービス側の制限などで少なくなる場合があります。</p>
  </details>

 </section>;
}
