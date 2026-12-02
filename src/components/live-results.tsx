'use client';
import {useEffect,useRef,useState} from 'react';
import {Heart,MessageCircle,Compass,Target,ArrowDown,Printer,ArrowUpRight} from 'lucide-react';
import type {LiveView} from '../server/live/view';
import InterestBenchmark from './interest-benchmark';
import {campaignFitScore} from '../domain/campaign-score';
type Report=NonNullable<LiveView['report']>;
type Campaign=NonNullable<Report['campaign']>;
const number=(value:number)=>value.toLocaleString('ja-JP');
const ratio=(count:number,total:number)=>total?`${(count/total*100).toFixed(1)}%`:'—';
const known=(counts:Record<string,number>)=>Object.entries(counts).reduce((sum,[label,count])=>sum+(label==='不明'?0:count),0);
const ages=['10代','20代','30代','40代','50代','60代以上','不明'];

function Distribution({title,counts,total}:{title:string;counts:Record<string,number>;total:number}){
 const entries=Object.entries(counts).filter(([label])=>label!=='不明').sort(([a],[b])=>title==='年代'?ages.indexOf(a)-ages.indexOf(b):a.localeCompare(b,'ja'));
 return <section className="live-distribution" aria-label={title}>
  <div className="live-demographic-heading"><h4>{title}</h4><span>記述を確認 <strong>{number(known(counts))}</strong> / {number(total)}人</span></div>
  <ul className="live-count-list">{entries.map(([label,count])=><li key={label}>
   <span>{label}</span><span className="live-count-value"><strong>{number(count)}人</strong><small>{ratio(count,total)}</small></span>
   <span className="live-count-bar" aria-hidden="true"><span style={{width:`${total?Math.min(100,count/total*100):0}%`}}/></span>
  </li>)}</ul>
  {total>0&&!entries.length&&<p className="form-hint">{title}を確認できる記述はありませんでした。</p>}
  {counts['不明']>0&&<p className="live-demographic-unknown">不明 <strong>{number(counts['不明'])}人</strong><span>{ratio(counts['不明'],total)}</span></p>}
  {!total&&<p className="form-hint">集計できる対象者はいません。</p>}
 </section>;
}

function AcquisitionScope({report}:{report:Report}){
 const engagement=report.engagement;
 return <section className="live-reaction-scope" aria-label="投稿全体の反応と今回の確認対象">
  <div className="live-scope-heading"><h4>投稿全体の反応と、今回調べた範囲</h4><small>取得時点</small></div>
  <div className="live-scope-sources">
   <div><span className="live-scope-source"><Heart size={17}/>投稿のいいね <strong>{number(report.displayedLikes)}<small>件</small></strong></span>
    <span className="live-scope-subset"><ArrowDown size={14}/>{engagement?.likersStatus==='empty_or_unavailable'?<>いいねした人の一覧を取得できませんでした</>:engagement?<>このうち <strong>{number(engagement.identifiedLikers)}人</strong> を今回の分析対象に</>:<>いいねした人の一覧は未取得</>}</span></div>
   <div><span className="live-scope-source"><MessageCircle size={17}/>投稿のコメント <strong>{number(report.displayedComments)}<small>件</small></strong></span>
    <span className="live-scope-subset"><ArrowDown size={14}/>{number(report.commentRecords)}件を取得し、<strong>{number(engagement?.commentPeople??report.analyzedPeople)}人</strong> を分析対象に</span></div>
  </div>
  <p className="live-scope-total">重複を除いた分析対象 <strong>{number(report.analyzedPeople)}人</strong>{engagement&&<span>両方に反応した{number(engagement.bothPeople)}人は1人として集計</span>}</p>
  <p className="form-hint">{engagement?`いいね一覧の取得は最大${number(engagement.likerLimit??20)}人まで。今回調べた一部の人についての結果で、投稿全体の評価ではありません。`:'この結果はコメントした人のみの分析です。いいねした人全体を代表する結果ではありません。'}</p>
 </section>;
}

function CampaignOutcome({campaign,total}:{campaign:Campaign|undefined;total:number}){
 const evaluated=campaign?.basis==='ai',matched=campaign?.matchedPeople??0,unknown=campaign?.unknownPeople??total;
 const fit=campaign?.analyzedPeople===total?campaignFitScore(campaign):null,score=fit?.score??null;
 const fitLabel=score===null?'総合評価に必要な情報が不足しています':score>=80?'確認できた情報では、案件との適合度が高い':score>=50?'確認できた情報では、一部の条件に適合しています':'確認できた情報では、案件との適合度が低い';
 const strongest=campaign?.criteria.filter(c=>c.matched>0).sort((a,b)=>b.matched-a.matched)[0];
 const leastKnown=campaign?.criteria.filter(c=>c.unknown>0).sort((a,b)=>b.unknown-a.unknown)[0];
 const title=!evaluated?'この結果には案件別の評価がありません':matched>0?`案件条件との接点を${number(matched)}人に確認しました`:unknown===total?'案件との接点を判断する材料が不足しています':'今回確認できた範囲では、案件との接点は見つかりませんでした';
 return <section className={`live-pr-outcome ${evaluated&&matched>0?'has-matches':''}`} aria-label="今回のPRで確認できたこと">
  <div className="live-result-heading"><h3><Target size={20}/>今回のPRで確認できたこと</h3><span className="live-outcome-badge">{evaluated?'案件要件に沿った分析':'案件別評価は未実施'}</span></div>
  <p className="report-section-kicker">01 / 総合サマリー</p>
  {evaluated&&<section className="live-fit-summary" aria-label="案件適合スコア">
   <div className="live-fit-points"><h4>案件適合スコア</h4>{score===null?<p className="score-withheld">採点保留</p>:<p><strong>{score}</strong><span> / 100点</span></p>}</div>
   <div className="live-fit-explanation"><strong>{fitLabel}</strong><p>{score===null?'すべての条件で、対象者の半数以上かつ30人以上を判断できたときに点数を表示します。':'各条件で判断できた人のうち、案件に合う人の割合を同じ重みで平均しています。'}</p>
    <div className="live-fit-coverage"><span>情報の充足度 <strong>{fit?`${fit.coverage.toFixed(1)}%`:'—'}</strong></span>{fit&&<progress max="100" value={fit.coverage} aria-label="案件条件を判断できた割合"/>}<small>{fit?`${number(total)}人 × ${fit.totalCriteria}条件のうち、判断できたのは${number(fit.determined)} / ${number(fit.possible)}項目`:'採点に必要な条件別データを確認できません。'}</small></div>
    {fit&&<p className="form-hint">1人以上を判断できた条件：{fit.scoredCriteria} / {fit.totalCriteria}。{fit.scoredCriteria<fit.totalCriteria?'未採点の条件があるため、案件全体の適合は未確定です。':'各条件を同じ重みで評価しています。'}</p>}
   </div>
  </section>}
  <h4>{title}</h4>
  {evaluated?<p>{matched>0?<><strong>{number(total)}人中 {number(matched)}人</strong> に、案件条件のいずれかに合う公開記述がありました。</>:<>反応した人の公開情報から、案件条件に合う記述を確認できませんでした。関心がないことや、PRの失敗を意味するものではありません。</>}</p>:<p>{campaign&&matched>0?<>保存済みの関心では<strong>{number(matched)}人</strong>に案件との接点がありますが、案件条件ごとのAI判定は行っていません。</>:<>案件条件ごとのAI判定がありません。以下で、反応した人の属性や普段の関心を確認できます。</>}</p>}
  {evaluated&&<div className="live-outcome-evidence"><span>案件との接点あり <strong>{number(matched)}人</strong><small>対象{number(total)}人の{ratio(matched,total)}</small></span><span>すべての条件が判断できない <strong>{number(unknown)}人</strong><small>情報不足を不関心と扱いません</small></span></div>}
  <div className="live-pr-reading"><strong>この結果の使い方</strong><p>{evaluated&&matched>0?'接点が見つかった条件を、次回のPRで届けたい層や訴求を考える材料にできます。':'公開情報だけで評価しきれないため、この結果だけでPRの良し悪しを決めないでください。'} 来場・購買・問い合わせなどの実績は未取得です。PR全体の成果は、それらの実績と合わせて判断します。</p></div>
  {campaign&&<>
   {evaluated?<><div className="report-section-title"><h4>条件ごとの評価</h4><span>人数の分母：{number(total)}人</span></div><div className="live-outcome-criteria" aria-label="案件条件別の反応">{campaign.criteria.map(c=>{const conditionScore=fit?.criteria.find(s=>s.id===c.id)?.score;return <section key={c.id}>
    <h4>{c.label}</h4><p>{c.requirement}</p>{c.displayNote&&<p className="form-hint">{c.displayNote}</p>}<div><span>接点を確認</span><strong>{number(c.matched)}<small>人</small></strong></div>
    <p className="live-criterion-score">{conditionScore!=null?<>条件の適合度 <strong>{conditionScore}</strong> / 100点</>:<>条件の採点は保留</>}<small>判断できた人数：{number(c.matched+c.notMatched)} / {number(total)}人</small></p>
    <div className="report-evidence-bar" role="img" aria-label={`接点あり${number(c.matched)}人、条件と異なる${number(c.notMatched)}人、判断できない${number(c.unknown)}人`}><span className="is-match" style={{width:`${total?c.matched/total*100:0}%`}}/><span className="is-different" style={{width:`${total?c.notMatched/total*100:0}%`}}/><span className="is-unknown" style={{width:`${total?c.unknown/total*100:0}%`}}/></div>
    <ul className="report-evidence-legend"><li><i className="is-match"/>接点あり <strong>{number(c.matched)}人</strong></li><li><i className="is-different"/>条件と異なる <strong>{number(c.notMatched)}人</strong></li><li><i className="is-unknown"/>判断できない <strong>{number(c.unknown)}人</strong></li></ul>
    <small>対象{number(total)}人の{ratio(c.matched,total)} ・ 判断できない{number(c.unknown)}人</small>
   </section>;})}</div></>:null}
   {evaluated&&<section className="report-next-actions" aria-label="次の施策のヒント"><div className="report-section-title"><h4><ArrowUpRight size={18}/>次の施策のヒント</h4><span>保存済みの結果から整理</span></div><div>
    <article><span>訴求を考える材料</span><h5>{strongest?`「${strongest.label}」との接点を活用`:'届けたい層を確認する材料を増やす'}</h5><p>{strongest?`この条件の公開記述を${number(strongest.matched)}人に確認しました。次回はこの層を意識した表現やクリエイティブを比較する候補です。`:'今回の公開情報では接点を確認できていません。関心がないと決めず、本人の体験や希望が分かる反応も合わせて確認します。'}</p></article>
    <article><span>判断材料を補う</span><h5>{leastKnown?`「${leastKnown.label}」は判断を保留`:'実際の成果と合わせて評価'}</h5><p>{leastKnown?`${number(leastKnown.unknown)}人はこの条件を判断できません。次回は、条件に関する質問や体験のコメントを募ると、公開プロフィールだけでは分からない接点を確認する材料になります。`:'来場・購入・問い合わせなどの実績と合わせて、今回のPRの成果を判断します。'}</p></article>
   </div><p className="form-hint">条件別の人数には重複があります。提案は施策の候補であり、効果を保証するものではありません。</p></section>}
   <details className="live-campaign-detail"><summary>{evaluated?'条件ごとの判定・案件の要件を見る':'保存済み情報と案件の要件を見る'}</summary>
    {evaluated&&<div className="live-score-method"><h4>スコアの計算方法</h4><p>各条件の点数 ＝ 接点あり ÷（接点あり ＋ 条件と異なる）× 100。条件ごとの点数を同じ重みで平均し、最後に四捨五入します。全員が不明の条件は採点せず、条件数を明記します。</p><p>情報の充足度 ＝ 判断できた条件別の項目数 ÷（対象人数 × 条件数）。不明を不適合として減点せず、情報量として別に表示します。条件ごとに対象者の半数以上かつ30人以上を判断できた場合に採点し、全条件がそろった場合に総合点を表示します。これは表示上の目安で、統計的な信頼度ではありません。</p><p>独自の指標です。選択中の分析対象についての評価であり、反応した人全体や売上への換算はしません。</p></div>}
    <div className="live-campaign-table-wrap"><table className="live-campaign-table"><thead><tr><th>案件の条件</th><th>接点あり</th><th>条件と異なる</th><th>判断できない</th></tr></thead><tbody>{campaign.criteria.map(c=><tr key={c.id}><th scope="row">{c.label}<small>{c.requirement}</small></th><td>{number(c.matched)}人</td><td>{number(c.notMatched)}人</td><td>{number(c.unknown)}人</td></tr>)}</tbody></table></div>
    <p className="form-hint">各条件は選択中の{number(total)}人を分母にしています。同じ人が複数の条件に合う場合があります。「接点あり」の合計人数では重複を除いています。</p>
    <h4>分析する案件の要件</h4><p className="live-brief-text">{campaign.brief}</p>
   </details>
  </>}
 </section>;
}

function InterestCard({group}:{group:NonNullable<Report['interestGroups']>[number]}){
 return <section className="live-interest-group" aria-label={group.label}><div><h4>{group.label}</h4><strong>{number(group.count)}<small>人</small></strong></div><details><summary>具体的な関心を見る</summary><ul>{group.interests.map(({label,count})=><li key={label}><span>{label}</span><strong>{number(count)}人</strong></li>)}</ul></details></section>;
}

export default function LiveResults({report,url,createdAt}:{report:Report;url?:string;createdAt?:string}){
 const reportRoot=useRef<HTMLElement>(null);
 useEffect(()=>{
  let opened:HTMLDetailsElement[]|null=null;
  const before=()=>{if(opened)return;opened=[...reportRoot.current?.querySelectorAll<HTMLDetailsElement>('details:not([open])')??[]];for(const detail of opened)detail.open=true;};
  const after=()=>{for(const detail of opened??[])detail.open=false;opened=null;};
  window.addEventListener('beforeprint',before);window.addEventListener('afterprint',after);
  return()=>{after();window.removeEventListener('beforeprint',before);window.removeEventListener('afterprint',after);};
 },[]);
 const [selection,setSelection]=useState<'all'|'likes'|'comments'>('all');
 const [featureSelection,setFeatureSelection]=useState<'matched'|'all'>('matched');
 const scope=report.cohorts&&selection!=='all'?selection:'all';
 const data=scope==='all'?report:report.cohorts![scope],total=data.analyzedPeople;
 const allFeaturesLabel=scope==='likes'?'いいねした人全体':scope==='comments'?'コメントした人全体':'反応した人全体';
 const canFocus=data.campaign?.basis==='ai'&&!!data.matchedAudience&&data.matchedAudience.analyzedPeople>0&&data.matchedAudience.analyzedPeople===data.campaign.matchedPeople;
 const focused=canFocus&&featureSelection==='matched',features=focused?data.matchedAudience!:data,featureTotal=features.analyzedPeople;
 const groups=features.interestGroups?.filter(group=>group.label!=='その他の関心')??[],other=features.interestGroups?.find(group=>group.label==='その他の関心');
 return <section ref={reportRoot} className="live-results marketing-report" aria-label="分析結果">
  {report.sampleSize===200&&<p className="analysis-start-notice">200人上限の検証レポートです。重複・投稿者本人の除外や取得状況により、対象は200人未満になる場合があります。</p>}
  <header className="marketing-report-header"><div><p className="report-section-kicker">マーケティングレポート</p><h3>PRマーケティングレポート</h3><p>反応の数から、案件との接点と次の施策へ。</p></div><button type="button" className="report-print-button" onClick={()=>window.print()}><Printer size={16}/>印刷・PDF保存</button></header>
  <div className="report-metadata"><span>集計対象：{scope==='all'?'全員（重複を除く）':scope==='likes'?'いいねした人':'コメントした人'} {number(total)}人</span>{createdAt&&Number.isFinite(Date.parse(createdAt))&&<span>分析受付：{new Date(createdAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})}</span>}{url&&<a href={url} target="_blank" rel="noopener noreferrer">対象の投稿を開く ↗</a>}</div>
  {url&&<p className="report-print-url">対象の投稿：{url}</p>}
  <nav className="report-section-nav" aria-label="レポートの項目"><a href="#report-assessment">案件の評価</a><a href="#report-audience">反応した人の特徴</a><a href="#report-coverage">調査範囲・情報量</a></nav>
  <p className="live-result-context" aria-label="分析対象の範囲">{report.engagement?<>投稿のいいね <strong>{number(report.displayedLikes)}件</strong> のうち、今回調べたのは <strong>{number(report.engagement.identifiedLikers)}人</strong>。コメントした <strong>{number(report.engagement.commentPeople)}人</strong> と合わせ、重複を除いた <strong>{number(report.analyzedPeople)}人</strong> の結果です。</>:<>投稿のコメント{number(report.displayedComments)}件のうち{number(report.commentRecords)}件を取得し、{number(report.analyzedPeople)}人を確認した結果です。いいねした人の一覧は未取得です。</>}</p>
  {report.engagement&&report.engagement.identifiedLikers<(report.engagement.likerLimit??20)&&report.displayedLikes>report.engagement.identifiedLikers&&<p className="live-acquisition-note" aria-label="取得上限と実際の人数">いいねの取得上限は{number(report.engagement.likerLimit??20)}人、今回の分析対象は{number(report.engagement.identifiedLikers)}人です。上限人数の取得を保証するものではありません。取得した一覧は{number(report.engagement.likerRecords)}件で、ユーザー名を確認できない記録は{number(report.engagement.unidentifiedLikers)}件です。重複と投稿者本人も対象から除いています。</p>}
  {report.engagement&&report.cohorts&&<div className="live-cohort-selection"><span>反応の種類</span><div className="live-audience-filters" role="group" aria-label="分析する反応の種類">
   {([['all','全員',report.analyzedPeople],['likes','いいねした人',report.cohorts.likes.analyzedPeople],['comments','コメントした人',report.cohorts.comments.analyzedPeople]] as const).map(([key,label,count])=><button type="button" key={key} aria-pressed={scope===key} onClick={()=>setSelection(key)}>{label}<span>{number(count)}人</span></button>)}
  </div></div>}
  {report.engagement&&<details className="report-population-details"><summary>人数の数え方を見る</summary><p className="live-population-equation" aria-label="対象人数の計算"><strong>人数の数え方</strong><span>いいね{number(report.engagement.identifiedLikers)}人 ＋ コメント{number(report.engagement.commentPeople)}人 − 重複{number(report.engagement.bothPeople)}人 ＝ 全員{number(report.analyzedPeople)}人</span><small>両方に反応した人は、全員の集計では1人として数えます。</small></p></details>}
  <div id="report-assessment"><CampaignOutcome campaign={data.campaign} total={total}/></div>
  <div id="report-audience" className={`live-feature-focus ${focused?'is-matched':'is-reference'}`}>
   <p className="report-section-kicker">02 / オーディエンスの特徴</p>
   <div className="live-feature-heading"><h3>{focused?`案件に接点がある${number(featureTotal)}人の特徴`:`参考：${allFeaturesLabel}の特徴`}</h3><span>{focused?'案件に接点あり':'全体の参考情報'}</span></div>
   {canFocus&&<div className="live-feature-options" role="group" aria-label="特徴を見る人を選ぶ">
    <button type="button" aria-pressed={focused} onClick={()=>setFeatureSelection('matched')}>案件に接点あり <strong>{number(data.matchedAudience!.analyzedPeople)}人</strong></button>
    <button type="button" aria-pressed={!focused} onClick={()=>setFeatureSelection('all')}>{allFeaturesLabel} <strong>{number(total)}人</strong></button>
   </div>}
   <p className="live-feature-context" aria-live="polite">{focused?<>ここから下は、上の案件条件に接点があった<strong>{number(featureTotal)}人</strong>だけの性別・年代・普段の関心です。</>:<>ここから下は、選択中の反応ユーザー<strong>{number(featureTotal)}人全体</strong>の参考情報です。案件条件への該当人数とは別の集計です。</>}</p>
  </div>
  <section className={`live-audience-features ${focused?'is-matched':'is-reference'}`} aria-label="選択した人の特徴">
  <section className="live-demographics" aria-label="反応した人の性別・年代"><h3>性別・年代</h3><p className="form-hint">{focused?'案件に接点がある':`${allFeaturesLabel}の`}{number(featureTotal)}人のうち、本人の記述で確認できた内訳です。割合には不明の人も含めています。</p>
   <div className="live-distribution-grid"><Distribution title="性別" counts={features.gender} total={featureTotal}/><Distribution title="年代" counts={features.age} total={featureTotal}/></div>
   <p className="form-hint">記述がない項目は不明です。名前や写真から推測していません。確認できた人だけの属性を、対象全体の傾向としては扱いません。</p>
   {features.genderAge&&<details className="live-demographic-cross"><summary>性別 × 年代の内訳を見る</summary><div className="live-campaign-table-wrap"><table className="live-campaign-table"><thead><tr><th>性別</th>{ages.map(age=><th key={age}>{age}</th>)}</tr></thead><tbody>{['女性','男性','不明'].map(gender=><tr key={gender}><th scope="row">{gender}</th>{ages.map(age=><td key={age}>{number(features.genderAge!.find(cell=>cell.gender===gender&&cell.age===age)?.count??0)}人</td>)}</tr>)}</tbody></table></div></details>}
  </section>
  {features.interestBenchmark&&<InterestBenchmark data={features.interestBenchmark} total={featureTotal}/>}
  <section className="live-interests" aria-label="反応した人の主な関心"><div className="live-interest-heading"><Compass size={21}/><h3>{focused?'この人たちの普段の趣味・関心':'全体の参考情報：普段の趣味・関心'}</h3></div>
   <p aria-label="趣味・関心の確認人数">{features.interestPeople>0?<><strong>{number(featureTotal)}人中 {number(features.interestPeople)}人</strong> の公開情報から、趣味・関心を確認しました。</>:<>関心を判断できる公開情報は見つかりませんでした。</>}</p>
   {featureTotal>features.interestPeople&&<p className="form-hint">{number(featureTotal-features.interestPeople)}人は、公開情報だけでは判断できません。</p>}
   <p className="form-hint">{focused?'上の案件条件に接点がある人たちの、普段の趣味や活動です。':'趣味・関心が分かった人数は、案件に合う人数を示すものではありません。'} この投稿への好意や購入意向を示すものではなく、複数の分野に入る人もいます。</p>
   {groups.length>0&&<div className="live-interest-groups">{groups.map(group=><InterestCard group={group} key={group.label}/>)}</div>}
   {other&&<details className="live-other-interests"><summary>その他の関心 <strong>{number(other.count)}人</strong> の内訳を見る</summary><ul className="live-interest-list">{other.interests.map(({label,count})=><li key={label}><span>{label}</span><strong>{number(count)}人</strong></li>)}</ul></details>}
   {!features.interestGroups?.length&&features.interests.length>0&&<ul className="live-interest-list">{features.interests.map(({label,count})=><li key={label}><span>{label}</span><strong>{number(count)}人</strong></li>)}</ul>}
  </section>
  </section>
  <section id="report-coverage" className="report-information" aria-label="調査範囲と不明の内訳"><p className="report-section-kicker">03 / 調査範囲と情報の限界</p><h3>どこまで分かったか</h3>
   <p>性別・年代・趣味・案件条件は、それぞれ確認できる情報が異なります。プロフィールを取得できても、すべての項目が分かるとは限りません。</p>
   {(report.profileCoverage||report.textCoverage)&&<><h4>取得できた量と、判断できた量を分けて確認</h4><dl className="report-availability report-source-coverage" aria-label="全体の取得率と本文利用率">{report.profileCoverage&&<div><dt>全体のプロフィール取得率</dt><dd>{ratio(report.profileCoverage.received,report.profileCoverage.requested)}</dd><small>{number(report.profileCoverage.received)} / {number(report.profileCoverage.requested)}人</small></div>}{report.textCoverage&&<div><dt>プロフィールの公開本文を利用</dt><dd>{ratio(report.textCoverage.publicWithText+report.textCoverage.privateWithText,report.textCoverage.total)}</dd><small>{number(report.textCoverage.publicWithText+report.textCoverage.privateWithText)} / {number(report.textCoverage.total)}人（全体）</small></div>}</dl><p className="form-hint">プロフィールの受信は、年齢や性別が分かることを意味しません。以下の記述確認数は、選択中の反応の種類で集計しています。</p></>}
   <dl className="report-availability"><div><dt>性別の記述を確認</dt><dd>{number(known(data.gender))}<small> / {number(total)}人</small></dd></div><div><dt>年代の記述を確認</dt><dd>{number(known(data.age))}<small> / {number(total)}人</small></dd></div><div><dt>趣味・関心を確認</dt><dd>{number(data.interestPeople)}<small> / {number(total)}人</small></dd></div></dl>
   {report.textCoverage?<><h4>取得したプロフィールの情報量</h4><p className="form-hint">以下は反応の種類の選択にかかわらず、今回調べた{number(report.textCoverage.total)}人全体の内訳です。</p><dl className="report-input-breakdown"><div><dt>公開アカウント・本文あり</dt><dd>{number(report.textCoverage.publicWithText)}人</dd></div><div><dt>鍵アカウント・公開自己紹介等あり</dt><dd>{number(report.textCoverage.privateWithText)}人</dd></div><div><dt>鍵アカウント・公開本文なし</dt><dd>{number(report.textCoverage.private-report.textCoverage.privateWithText)}人</dd></div><div><dt>公開アカウント・本文なし</dt><dd>{number(report.textCoverage.publicWithoutText)}人</dd></div><div><dt>プロフィール未取得</dt><dd>{number(report.textCoverage.unavailable)}人</dd></div></dl><p className="form-hint">本文があっても、本人の年齢・性別や案件との接点が書かれていなければ不明です。公開アカウントで投稿本文を使えたのは{number(report.textCoverage.withPosts)}人。入力配分を記録した公開{number(report.textCoverage.audited)}人のうち、文字数上限で一部の本文を省いたのは{number(report.textCoverage.budgetLimited)}人です。</p></>:<p className="report-audit-unavailable">この保存済み結果には、入力した本文量の詳しい記録がありません。鍵アカウントだから情報がない、あるいは判定ロジックだけが原因とは断定できません。新しい記録では、公開自己紹介の有無や入力枠による省略も集計します。</p>}
  <details className="live-source-details"><summary>調査範囲・情報の充足度を確認する</summary>
   <p className="form-hint">この内訳は、{allFeaturesLabel}{number(total)}人の情報量です。</p>
   <AcquisitionScope report={report}/>
   <dl className="live-coverage-grid">{[['性別',known(data.gender)],['年代',known(data.age)],['関心',data.interestPeople]].map(([label,count])=><div key={label}><dt>{label}の根拠あり</dt><dd><strong>{number(Number(count))}</strong><span> / {number(total)}人</span></dd></div>)}</dl>
   <p className="form-hint">選択中の{number(total)}人には、鍵アカウント{number(data.privatePeople)}人、判定材料が不足{number(data.insufficientPeople)}人も含みます。鍵アカウントの公開自己紹介は利用できますが、非公開の投稿は使いません。</p>
   {report.profileCoverage&&<p className="form-hint" aria-label="全体のプロフィール取得結果">全体のプロフィール取得：{number(report.profileCoverage.received)}人 ／ 未取得：{number(report.profileCoverage.unavailable)}人。未取得の人も分析対象に含め、属性・関心は不明として集計します。</p>}
   {report.engagement&&<p className="form-hint">いいね一覧の取得：{number(report.engagement.likerRecords)}人 / 投稿の表示いいね：{number(report.displayedLikes)}件（{ratio(report.engagement.likerRecords,report.displayedLikes)}）。コメント取得：{number(report.commentRecords)}件 / 投稿の表示コメント：{number(report.displayedComments)}件（{ratio(report.commentRecords,report.displayedComments)}）。取得順や公開範囲に偏りがあるため、投稿全体へ換算しません。重複と投稿者本人は対象人数から除いています。</p>}
   {report.engagement?.likersStatus==='empty_or_unavailable'&&<p className="form-hint">いいねした人の一覧は取得できませんでした。「いいねした人が0人」という意味ではありません。</p>}
   {(report.engagement?.unidentifiedLikers??0)>0&&<p className="form-hint">いいね一覧のうち{number(report.engagement!.unidentifiedLikers)}人はユーザー名を確認できず、分析対象に含めていません。</p>}
   <p className="form-hint">{report.sampleSize===200?'この結果は200人上限の検証です。いいね最大180人・コメント最大20件・プロフィール最大200人。重複や取得状況で200人未満になる場合があります。':report.scopeMode==='available_likes'?'いいね最大1,000人・コメント最大20件・プロフィール最大1,020人。':report.engagement?'この保存済み結果はいいね最大20人・コメント最大20件・プロフィール最大40人。':'この保存済み結果はコメント最大20件・プロフィール最大20人。'}返信は対象外です。プロフィール取得に含まれた公開自己紹介・投稿本文を利用し、過去365日の投稿を網羅した調査ではありません。</p>
   {report.textCoverage?.withComments!==undefined&&<p className="form-hint">今回の投稿に対する本人のコメント本文を判定に使えたのは、全体で{number(report.textCoverage.withComments)}人です。本人と同じユーザー名のコメントだけを使い、コメントの日時と投稿体験の日時は区別します。</p>}
   {report.aiQuality&&report.aiQuality.incomplete>0&&<p className="form-hint">AIの有効な応答を確認できなかった{number(report.aiQuality.incomplete)}人は、AIで判定する項目を不明としています。本人の明記から機械的に確認できる年齢・性別は別途集計します。</p>}
   {report.ai&&<p className="form-hint">{report.ai.calls>0?`AI分析：OpenAI / ${report.ai.model}。公開情報のない人にはAI判定を行いません。`:'この分析ではOpenAIによる判定を行っていません。'}</p>}
   <p className="form-hint">リーチ・保存・シェア・来場・購買の実績は取得していません。</p>
  </details>
  </section>
 </section>;
}
