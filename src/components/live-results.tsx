'use client';
import {useState} from 'react';
import {Compass,Target,Printer,ArrowUpRight} from 'lucide-react';
import type {LiveView} from '../server/live/view';
import InterestBenchmark from './interest-benchmark';
import {campaignFitScore} from '../domain/campaign-score';
type Report=NonNullable<LiveView['report']>;
type Campaign=NonNullable<Report['campaign']>;
const number=(value:number)=>value.toLocaleString('ja-JP');
function CampaignOutcome({campaign,total}:{campaign:Campaign|undefined;total:number}){
 const evaluated=campaign?.basis==='ai';
 const score=evaluated&&campaign.analyzedPeople===total?(campaignFitScore(campaign)?.score??null):null;
 const strongest=campaign?.criteria.filter(c=>c.matched>0).sort((a,b)=>b.matched-a.matched)[0];
 return <section className="live-pr-outcome" aria-label="今回のPRで確認できたこと">
  <div className="live-result-heading"><h3><Target size={20}/>今回のPRで確認できたこと</h3></div>
  {evaluated?<>
   <h4>{campaign.matchedPeople>0
    ? <><strong>{number(total)}人中 {number(campaign.matchedPeople)}人</strong>に、案件の条件のいずれかに合う記述がありました</>
    : campaign.unknownPeople===total?'案件との接点を判断する材料が不足しています':'公開情報からは案件との接点を確認できませんでした'}</h4>
   <p className="form-hint">{campaign.unknownPeople>0&&<>公開情報だけでは{number(campaign.unknownPeople)}人について判断できません。</>}来場・購入の実績は計測していません。</p>
   <section className="report-score-line" aria-label="案件適合スコア"><strong>案件適合スコア　{score===null?'採点保留':score+' / 100点'}</strong>　{score===null?'判断に使える情報が限られています。':'各条件で判断できた人のうち、条件に合う人の割合を平均した点数です。'}</section>
   {campaign.criteria.length>0&&<><h4>条件別に確認できた人数</h4>
    <ul className="live-interest-list" aria-label="案件条件別の反応">{campaign.criteria.map(c=><li key={c.id}><span>{c.label}{c.displayNote&&<small>（{c.displayNote}）</small>}</span><strong>{number(c.matched)}人</strong></li>)}</ul>
    <p className="form-hint">同じ人が複数の条件に合う場合があります。{campaign.criteria.some(c=>c.matched===0)&&'0人は、該当する記述を確認できなかった条件です。'}</p>
   </>}
   <section className="report-next-actions" aria-label="次の施策のヒント">
    <h4><ArrowUpRight size={18}/>次の施策のヒント</h4>
    <p>{strongest?<>次の投稿では「{strongest.label}」に合わせた内容を試し、反応を比べてみましょう。</>:'次の投稿では、今回の案件に関する体験をコメントで聞いてみましょう。'}</p>
   </section>
  </>:<p>案件別評価は未実施です。下に、今回調べた人の特徴を表示します。</p>}
  {campaign?.brief&&<details className="live-campaign-detail"><summary>今回の案件の要件を見る</summary><p className="live-brief-text">{campaign.brief}</p></details>}
 </section>;
}

function InterestCard({group}:{group:NonNullable<Report['interestGroups']>[number]}){
 return <section className="live-interest-group" aria-label={group.label}><div><h4>{group.label}</h4><strong>{number(group.count)}<small>人</small></strong></div><details><summary>具体的な関心を見る</summary><ul>{group.interests.map(({label,count})=><li key={label}><span>{label}</span><strong>{number(count)}人</strong></li>)}</ul></details></section>;
}

export default function LiveResults({report,url,createdAt}:{report:Report;url?:string;createdAt?:string}){
 const [selection,setSelection]=useState<'all'|'likes'|'comments'>('all');
 const [featureSelection,setFeatureSelection]=useState<'matched'|'all'>('all');
 const scope=report.cohorts&&selection!=='all'?selection:'all';
 const data=scope==='all'?report:report.cohorts![scope],total=data.analyzedPeople;
 const allFeaturesLabel=scope==='likes'?'いいねした人全体':scope==='comments'?'コメントした人全体':'反応した人全体';
 const canFocus=data.campaign?.basis==='ai'&&!!data.matchedAudience&&data.matchedAudience.analyzedPeople>0&&data.matchedAudience.analyzedPeople===data.campaign.matchedPeople;
 const focused=canFocus&&featureSelection==='matched',features=focused?data.matchedAudience!:data,featureTotal=features.analyzedPeople;
 const groups=features.interestGroups?.filter(group=>group.label!=='その他の関心')??[],other=features.interestGroups?.find(group=>group.label==='その他の関心');
 return <section className="live-results marketing-report" aria-label="分析結果">
  <header className="marketing-report-header"><h3>PRマーケティングレポート</h3><button type="button" className="report-print-button" onClick={()=>window.print()}><Printer size={16}/>印刷・PDF保存</button></header>
  <div className="report-metadata">{report.sampleSize===200&&<span>200人上限の分析</span>}<span>集計対象：{scope==='all'?'全員（重複を除く）':scope==='likes'?'いいねした人':'コメントした人'} {number(total)}人</span>{createdAt&&Number.isFinite(Date.parse(createdAt))&&<span>分析受付：{new Date(createdAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})}</span>}{url&&<a href={url} target="_blank" rel="noopener noreferrer">対象の投稿を開く ↗</a>}</div>
  {url&&<p className="report-print-url">対象の投稿：{url}</p>}
  <nav className="report-section-nav" aria-label="レポートの項目"><a href="#report-assessment">案件の評価</a><a href="#report-audience">反応した人の特徴</a></nav>
  <p className="live-result-context" aria-label="分析対象の範囲">{report.engagement?<>投稿のいいね <strong>{number(report.displayedLikes)}件</strong> のうち、今回調べたのは <strong>{number(report.engagement.identifiedLikers)}人</strong>。コメントした <strong>{number(report.engagement.commentPeople)}人</strong> と合わせ、重複を除いた <strong>{number(report.analyzedPeople)}人</strong> の結果です。</>:<>投稿のコメント{number(report.displayedComments)}件のうち{number(report.commentRecords)}件を取得し、{number(report.analyzedPeople)}人を確認した結果です。いいねした人の一覧は未取得です。</>}</p>
  {report.engagement?.likersStatus==='empty_or_unavailable'&&<p className="form-hint">いいねした人の一覧を取得できなかったため、コメントした人のみを集計しています。</p>}
  {report.engagement&&report.cohorts&&<div className="live-cohort-selection"><span>反応の種類</span><div className="live-audience-filters" role="group" aria-label="分析する反応の種類">
   {([['all','全員',report.analyzedPeople],['likes','いいねした人',report.cohorts.likes.analyzedPeople],['comments','コメントした人',report.cohorts.comments.analyzedPeople]] as const).map(([key,label,count])=><button type="button" key={key} aria-pressed={scope===key} onClick={()=>setSelection(key)}>{label}<span>{number(count)}人</span></button>)}
  </div></div>}
  {report.engagement&&<details className="report-population-details"><summary>人数の数え方を見る</summary><p className="live-population-equation" aria-label="対象人数の計算"><span>いいね{number(report.engagement.identifiedLikers)}人 ＋ コメント{number(report.engagement.commentPeople)}人 − 重複{number(report.engagement.bothPeople)}人 ＝ 全員{number(report.analyzedPeople)}人</span></p></details>}
  <div id="report-assessment"><CampaignOutcome campaign={data.campaign} total={total}/></div>
  <div id="report-audience" className={`live-feature-focus ${focused?'is-matched':'is-reference'}`}>
   <div className="live-feature-heading"><h3>{focused?`案件に接点がある${number(featureTotal)}人の特徴`:`${allFeaturesLabel}の特徴`}</h3></div>
   {canFocus&&<div className="live-feature-options" role="group" aria-label="特徴を見る人を選ぶ">
    <button type="button" aria-pressed={focused} onClick={()=>setFeatureSelection('matched')}>案件に接点あり <strong>{number(data.matchedAudience!.analyzedPeople)}人</strong></button>
    <button type="button" aria-pressed={!focused} onClick={()=>setFeatureSelection('all')}>{allFeaturesLabel} <strong>{number(total)}人</strong></button>
   </div>}
  </div>
  <section className={`live-audience-features ${focused?'is-matched':'is-reference'}`} aria-label="選択した人の特徴">
  <InterestBenchmark data={features.interestBenchmark} total={featureTotal}/>
  <section className="live-interests" aria-label="反応した人の主な関心"><div className="live-interest-heading"><Compass size={21}/><h3>普段の趣味・関心</h3></div>
   <p aria-label="趣味・関心の確認人数">{features.interestPeople>0?<><strong>{number(featureTotal)}人中 {number(features.interestPeople)}人</strong> の公開情報から、趣味・関心を確認しました。</>:<>関心を判断できる公開情報は見つかりませんでした。</>}</p>
   {features.interestPeople>0&&<p className="form-hint">複数の趣味を持つ人もいます。</p>}
   {groups.length>0&&<div className="live-interest-groups">{groups.map(group=><InterestCard group={group} key={group.label}/>)}</div>}
   {other&&<details className="live-other-interests"><summary>その他の関心 <strong>{number(other.count)}人</strong> の内訳を見る</summary><ul className="live-interest-list">{other.interests.map(({label,count})=><li key={label}><span>{label}</span><strong>{number(count)}人</strong></li>)}</ul></details>}
   {!features.interestGroups?.length&&features.interests.length>0&&<ul className="live-interest-list">{features.interests.map(({label,count})=><li key={label}><span>{label}</span><strong>{number(count)}人</strong></li>)}</ul>}
  </section>
  </section>
 </section>;
}
