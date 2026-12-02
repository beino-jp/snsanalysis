import type { AudienceAggregate } from '../server/live/view';

export default function InterestBenchmark({data,total}:{data:NonNullable<AudienceAggregate['interestBenchmark']>;total:number}){
 return <section className="live-interests" aria-label="同じ趣味を持つ層の参考分布">
  <h3>同じ趣味を持つ層の参考分布</h3>
  <p>集計に使えた人は <strong>{data.covered.toLocaleString('ja-JP')}人</strong>（選択中の{total.toLocaleString('ja-JP')}人のうち、趣味が全国調査の活動に対応した人）です。</p>
  {data.covered>0?<><p className="form-hint">この{data.covered.toLocaleString('ja-JP')}人の趣味の組み合わせを、国内で同じ活動をした人の構成に当てはめた目安です。今回の利用者の実際の構成とは異なる可能性があります。</p>
   <div className="live-distribution-grid">{([['性別',data.sex],['年代',data.age]] as const).map(([title,rows])=>
    <section key={title} className="live-distribution"><h4>{title}の参考割合</h4>
     <ul className="live-count-list">{rows.map(({label,percent})=><li key={label}><span>{label}</span><strong>{percent}%</strong>
      <span className="live-count-bar" aria-hidden="true"><span style={{width:percent+'%'}}/></span></li>)}</ul>
    </section>)}</div>
   <details className="live-demographic-cross"><summary>使用した活動と計算方法</summary>
    <p>{data.activities.join('、')}</p><p>各活動の全国の行動者数から、男女別・年代別の割合を求めています。1人の重みを1とし、対応する活動が複数ある場合は均等に配分しています。表示は整数に丸めています。</p>
   </details></>:<p className="form-hint">選択中の人については、保存済みの趣味と全国調査の活動に一致する項目がなく、参考割合を計算できません。</p>}
  <p className="form-hint">出典　<a href="https://www.stat.go.jp/data/shakai/2021/kekka.html" target="_blank" rel="noopener noreferrer">総務省統計局「令和3年社会生活基本調査」</a>（全国・10歳以上）。Instagram利用者との年齢構成や調査時期の違いは補正していません。</p>
 </section>;
}
