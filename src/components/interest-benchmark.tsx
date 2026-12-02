import type { AudienceAggregate } from '../server/live/view';

type Props = { data: AudienceAggregate['interestBenchmark']; total: number };

export default function InterestBenchmark({ data, total }: Props) {
  const title = <h3>性別・年代</h3>;
  if (!data?.covered) {
    const message = !total ? '集計できる対象者はいません。' : data
      ? '全国調査の活動に対応する趣味が見つからず、参考割合を表示できません。'
      : 'この結果には趣味に基づく参考分布の集計がありません。';
    return <section className="live-demographics" aria-label="性別・年代の参考分布">
      {title}<p className="form-hint">{message}</p>
    </section>;
  }

  return <section className="live-demographics" aria-label="性別・年代の参考分布">
    {title}
    <p>対象{total.toLocaleString('ja-JP')}人のうち、<strong>{data.covered.toLocaleString('ja-JP')}人の趣味</strong>をもとにした参考分布です。</p>
    <p className="form-hint">グラフは、全国調査で同じ活動をした人の構成を示します。投稿に反応した人の実際の性別・年代とは異なる場合があります。</p>
    <div className="live-distribution-grid">
      {([['性別', data.sex], ['年代', data.age]] as const).map(([title, rows]) =>
        <section key={title} className="live-distribution" aria-label={title + 'の参考割合'}>
          <h4>{title}の参考割合</h4>
          <ul className="live-count-list">{rows.map(({ label, percent }) =>
            <li key={label}><span>{label}</span><strong>{percent}%</strong>
              <span className="live-count-bar" aria-hidden="true"><span style={{ width: percent + '%' }}/></span>
            </li>
          )}</ul>
        </section>
      )}
    </div>
    <details className="live-demographic-cross">
      <summary>集計に使った活動・計算方法・出典</summary>
      <p>{data.activities.join('、')}</p>
      <p>各活動の全国の行動者数から男女別・年代別の割合を求め、今回の趣味の組み合わせに応じて平均しています。1人の重みは1とし、複数の活動に該当する場合は均等に配分します。割合は整数に丸めています。</p>
      <p className="form-hint">調査対象は全国の10歳以上です。調査時期やInstagram利用者との構成の違いは補正していません。出典　<a href="https://www.stat.go.jp/data/shakai/2021/kekka.html" target="_blank" rel="noopener noreferrer">総務省統計局「令和3年社会生活基本調査」</a></p>
    </details>
  </section>;
}
