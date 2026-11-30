# 先方テストの管理者向け準備

2026-11-30更新。一次ゴールと検証状態は [CLIENT-TEST.md](CLIENT-TEST.md) を参照。

直近はユーザー本人がこのテスト環境のUI/UXをPCで録画してお客さんへ提示する段階。[CUSTOMER-REVIEW.md](CUSTOMER-REVIEW.md)を先に参照する。お客さんのOK後に別の本番環境を作る予定であり、現時点で招待や本番構築を進めない。

## 現在の共有環境

- URL: https://test.beino-insight.com
- Cloudflare: beino-insight-test / 専用の分析Workflows / Hyperdrive。
- Supabase: 専用snsanalysisプロジェクト。実認証とDB接続、管理者での実分析を確認済み。
- 一般の招待ユーザーは /analyze が入口。管理者用のモック画面・JSON取込・生データAPIは利用させない。
- 管理者も一般ユーザーも/analyzeで投稿分析、/analyze/historyで保存済み履歴を利用する。通常のメニューに録画用デモや開発用画面は表示しない。旧/analyze/demoは/analyzeへ移動する。従来モックの/admin/mockと状態確認の/admin/live-statusは管理者専用の別URLとして残す。
- 先方にAPIキー・ファイル・ターミナル・Dockerの準備を求めない。VPSの追加契約は不要。

## 送信保留

ユーザーは最初のテスターを指定したが、招待はまだ送らないよう明示している。実メールはignored .client-test.local.jsonのみを参照し、公開文書・fixture・GitHubへ転記しない。

以下は送信再開の明示指示を受けた後に行う手順であり、現時点で実行しない。

1. Cloudflareの設定→ランタイム変数とシークレット→プロダクションで、ALLOWED_EMAILSに招待先を追加する。ADMIN_EMAILSには追加しない。既存値を置き換えて他の許可ユーザーを消さない。
2. 最新の本人承認で月間API管理枠15,000円、1回3,000円以内。使用済み額・予約は保持する。次の有料取得は別途、対象と範囲を確認する。
3. 新設定の配置を確認する。
4. Supabase Authentication→Users→Add user→Send invitationから招待する。既存ユーザーなら重複作成せず状態を確認する。
5. 先方がメールの新しいリンクからパスワードを設定し、通常ログインできることを確認する。パスワードやリンク内のトークンをチャットへ送らせない。
6. 自分の履歴/集計だけが見えること、管理画面に入れないこと、投稿URL・案件要件の入力までを確認する。
7. 次の有料取得は対象と枠を明示し、了承後に一度だけ開始する。

## 表示と動作の確認

- 分析対象、非公開、材料不足が別々に分かる。
- 性別・年代・関心の根拠あり人数と、不明を含む分母が分かる。
- 関心の同義タグは同じ人を二重に数えない。
- タブを閉じたり更新したりしても履歴から戻れ、更新だけでは再取得しない。
- 費用確認画面とチェックは設けず、開始時にサーバーが推定3,000円超を拒否する。月間15,000円・拡張予約3,000円をサーバーで管理し、不足時は受付不可を表示する。予約の最終判定はサーバーのトランザクションで行う。
- 問題が起きたら再登録せず、管理者へ分析日時と画面のメッセージを伝える。費用不明のまま予約を解除しない。

## 開発者の再現検証

Playwrightのlive.spec.tsとclient-access.spec.tsを、明示的なローカルfixture Workerだけに対して実行する。

- E2E_LIVE_FIXTURES=true
- E2E_BASE_URLはlocalhostまたは127.0.0.1。
- E2E_DATABASE_URLもローカル専用PostgreSQL。実データDBを指定しない。
- 偽キー、架空メール、署名済みのテストセッションのみを使う。実招待メールは送らない。
- 有料API向けのブラウザ通信はテスト応答で置き換える。fixture WorkerにはLIVE_ANALYSIS_WORKFLOWのbindingを付けず、誤って開始APIへ到達しても実プロバイダーを起動できなくする。

ローカルの権限制御と模擬APIのブラウザ検証は、実際の先方がSupabaseの招待メールから入る確認とは別の証拠。

ログインの実POSTをローカルworkerdで検証するときは、fixtureのmainをtests/fixtures/cloudflare-local-entry.mjsにする。WranglerのHTTP開発プロキシがOriginのスキームをHTTPへ変えるため、このラッパーが偽のHTTPS終端を再現する。専用の偽Origin・偽キー・偽署名鍵・空の実分析bindingを検査し、productionのOrigin検証は変更しない。本番wrangler.jsonのmainにこのfixtureを指定しない。

## 取得範囲拡張の限定移行

新規はいいね最大1,000人＋コメント20件、重複除外後最大1,020人。旧34人の実完了は確認済みだが、拡張後の追加有料実行はしていない。既存DBはdb/migrations/20261130_expand_live_ceiling.sqlを適用し、ceiling_yen制約だけを300から3,000へ更新する。本人のSQL成功画面を2026-11-30に確認済み。db:setupの再実行や既存台帳リセットはしない。
