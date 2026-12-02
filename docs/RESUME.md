# 現在の直近マイルストーン（2026-11-30、最優先）

**テスト環境のUI/UXをユーザー本人がPCで画面録画し、お客さんへ提示してOKを得る。その後に本番環境を作る。** ユーザーが最新の順序として明示した。今は先方への招待や本番環境の作成を進めない。実際に使う画面の確認手順はdocs/CUSTOMER-REVIEW.mdを参照。録画専用デモは作らず、通常の製品UIを提示するという最新指示を優先する。

以下の先方自身による操作は後続の製品ゴールであり、録画レビュー前の必須条件として招待を求めない。

## 後続の製品ゴール

**先方が共有URLにログインし、Instagram投稿URLと案件要件から、開始→進捗→案件条件に沿った実データの集計結果まで試せる状態にする。** 費用確認画面・チェックは最新指示で撤去する。 管理者で1件完走しただけで、このゴール全体を完了扱いしない。

- 本来の対象は「いいね＋コメント」の反応ユーザーと再確認済み。コメントだけで仕様を完了扱いにしない。PR#15で関心の分野別集計と、いいね最大20人＋コメント最大20件/最大40プロフィールの接続を実装・テスト環境へ反映済み。ユーザーが前回の投稿・上限300円で1回の実取得確認を承認。本人の完了画面で、いいね20人＋コメント15人−重複1人＝34人を確認済み。今回の拡張前の結果であり、最大1,000人の実取得を証明するものではない。docs/ENGAGEMENT-ACQUISITION.mdを参照。
- 管理者本人で15人の実分析が完了。対象外タグ修正後の画面で関心5/15、円換算目安20円を確認済み。再取得しない。
- ユーザーは一次ゴールへの実装継続を指示。結果画面の日本語タグ統合、分母/不明/根拠あり人数の整理、クライアント権限とPC/スマホのローカル検証、先方向け説明を実装・配置済み。実際の先方による確認は招待後に残る。
- 最初のテスターは指定済み。ただし「招待はまだ送らない」と明示。宛先はignored .client-test.local.jsonにのみ保存し、送信/ユーザー作成/許可リスト変更はしない。再開指示があるまで保留する。
- ユーザーが利用枠の調整を指示。最新の承認は月間API管理枠15,000円、1回3,000円以内。最大1,000いいね＋20コメント、重複除外後最大1,020人へ拡張する。既存の使用額・予約を保持し、新規取得はこの作業では開始しない。Supabaseのceiling_yen制約を3,000円へ変更する限定SQLは本人画面でSuccessを確認済み。招待は保留する。
- 主にPCで利用する想定とユーザーが指定。PCの操作を基本に進める。
- ログインの連続試行を共有DBで制限し、PC画面に再試行までの待ち時間を表示する修正をPR#12で統合・配置済み。公開APIへの空入力1回で401/no-store/Cookieなしを確認。実際の先方ログインは引き続き招待後に確認する。
- ユーザーから録画専用デモをやめて実際に出すUIへ直す指示を受領。PR#14で録画メニュー/再生操作/架空データ生成を削除・テスト環境へ反映済み。/analyzeの投稿分析と/analyze/historyの実履歴へ統一し、旧/analyze/demoは/analyzeへ移動する。PR#13のデモは撤去済み。公開配置の証拠は末尾の最新記録を参照。
- 直近のお客さん向け画面の確認はdocs/CUSTOMER-REVIEW.md、後続の操作テストの受け入れ条件はdocs/CLIENT-TEST.md、準備手順はdocs/TEST-ENVIRONMENT.md、先方向け説明はdocs/CLIENT-HANDOFF.md。以下は過去の経緯であり、古いVPS/ZIP手順や「実環境未配備」の記録を現在の状態と混同しない。

---

# 作業再開メモ — 2026-11-26（日本時間）

## 最優先の依頼

ユーザーは本日は終了。新しい有料取得・分析は実行しない。
次回は「不足するデータをどう補うか」を検討済みの状態から始め、検証と実装をスムーズに再開する。
ユーザーの目的はユーザー名・コメント一覧ではなく、属性・どんな人か・案件に合うかの判断。
ユーザーはエンジニアではない。Macの画面とクリック箇所を具体的に、コマンドはコピー可能に案内する。
根拠なくUIラベルやAPI仕様を断定しない。繰り返しのZIP更新・スクリーンショット依頼を減らす。
秘密や実データJSONをチャットに要求しない。

## 目的と制約

- InstagramのPR投稿の反応ユーザーを分析。属性、関心、タグ、選定条件、根拠、プロフィール導線。
- 案件目的を聞き、不足条件を質問、配点を確認し根拠付きの適合スコアを出す。
- 新規候補探索は100プロフィール×直近20投稿まで比較、最大10人推薦。1回3,000円上限。
- 利用者5人未満、月額運用10,000円以内を目指す。
- 今回の少量検証は別枠300円。プロフィール取得の累積API枠0.10 USD。
- 将来は先方にテストしてもらえる共有開発環境。Cloudflare DNS、常駐アプリとワーカーのサーバー、Supabase DB/認証を構成案として提示。契約・デプロイは未完了。
- 画像非保存、実個人情報は90日削除方針。ローカルファイル自動削除は未実装。

## 保存場所と起動

- 開発ソース `/workspace/reach-insight`。
- GitHub `beino-jp/snsanalysis`。ブランチ `codex/prepare-live-validation`、PR #1。
- このメモ作成前の先頭コミット `3e1c4b4`。mainへマージしていない。
- ユーザーのMacは `~/Downloads/reach-insight`。ZIPで更新している。git clone前提にしない。
- Macの `.env` にAPIFY_TOKEN、OPENAI_API_KEY。クラウドに秘密はない。
- DATA_PROVIDER=mock、LLM_PROVIDER=mock、DEMO_AUTH=trueを基本に、少量実検証は専用CLIのみ。Webの全体パイプラインを実データ化したわけではない。
- OpenAIは専用Project、Chat completionsのRequest権限。gpt-4.1-mini。
- MacにOpenAI入力0.40/output1.60 USD per millionを設定。次回使う前にモデルの現行料金・利用可能性を公式で再確認する。
- Docker Desktopが開いていてもDBが停止していることがあった。

```sh
cd ~/Downloads/reach-insight
docker compose up -d --wait db
npm run db:setup
npm run dev
```

ブラウザ `http://localhost:3000`。起動ターミナルは開いたままにする。
別コマンドは別ターミナル（Command+N）で実行。

## 実検証の到達点（ユーザーのMacとスクリーンショットで確認）

1. 投稿情報1件とコメント15件・ユニーク15人の取得成功。
2. 表示いいね6,124、表示コメント93、取得率16.1%。投稿全体・いいね全体を代表する標本ではない。
3. 初回probeは本文・ユーザー情報を残さず外部保存先を削除。集計だけUI取込成功。
4. retain-comments版で本文・ユーザー名保存、UI一覧・Instagramプロフィール導線成功。
5. プロフィール取得とAIによる属性・関心分析が15/15処理完了し、audience JSONをUIへ取込成功。
6. 表示は性別：女性1人・不明14人、年代：不明15人。公開情報がある一部は旅行・ダイビング・ゴルフ等や犬好きを抽出。非公開・情報不足が複数あり。正確な内訳はスクリーンショットだけでは不明。
7. 明示的自己記述から属性を判定している。氏名・容姿・絵文字で補っていない。
8. AIの自己評価100%が多く表示され、校正済み精度のように見える問題がある。
9. 集計→個別明細のUIに改善余地。処理完了人数と、根拠を持って判定できた人数を区別すべき。

実対象URLは公開ソースや本メモに追加しない。クラウドの `.live-test.local.json` 等のローカル記録と、この会話の既存URLを参照。
実ユーザー名・本文・プロフィールはpublicリポジトリに入れない。

## ローカルファイルと取込

ユーザーMacの `.p0-results/` に以下の種類がある。
- `probe-投稿ID.json`：集計のみ。
- `comments-投稿ID.json`：コメント本文とユーザー名。
- `audience-投稿ID.json`：分析済み。現在の成果物。再取得せず使う。
- `.preflight-*`、`.before-recovery-*`：過去記録を保全したもの。削除しない。

ブラウザの「実データの取得記録」で投稿URLとaudience JSONを指定。
ファイル選択画面でCommand+Shift+G、`~/Downloads/reach-insight/.p0-results/`。
取込だけではAPI課金しない。DBのvalidation_reportsは90日削除対象。
JSONには個人情報があるのでアップロード・Git共有しない。

## 重要な実装

- `scripts/lib/instagram-probe.mjs`：Apify料金とBuild入力を事前確認、PPE課金枠、開始の自動retryなし、成功と費用の確認、外部保存先とrun削除。
- `scripts/probe-instagram.mjs`：dry-run既定、--executeで有料取得、--retain-comments明細保存、exclusiveファイルで二重実行を防止。
- `scripts/analyze-audience.ts`：comments JSONから最大20人、プロフィール取得→AI分析。自己紹介とプロフィール応答に含まれる投稿テキスト最大20件、AI入力本文合計1500文字/人。画像なし。投稿専用Actorでの追加取得はまだない。
- `src/domain/audience.ts`：出力schema、引用が実入力に存在するか確認、低confidence/根拠不足は不明。自由作文descriptionは検証済み関心タグから再生成。
- `scripts/check-audience-ai.ts`：架空データだけの少額AI診断。実行済みで通信/strict出力成功、798 tokens。
- `scripts/lib/audience-errors.ts`：秘密や本文を除いたHTTP状態・schemaパスを表示/記録。
- `scripts/lib/audience-recovery.ts`：旧版の保存欠落だけを一度明示的に復旧し、過去取得費を差し引いた残りの枠に制限。
- `src/domain/validation-report.ts`、`src/app/api/validation-reports/route.ts`、`src/components/validation-reports.tsx`：取込・DB保存・属性UI。取込は外部照合済みを保証するものではない。
- メインのmock PR解析/目的スコア/候補推薦の実データProvider接続は未完了。

## 遭遇した不具合と現状

- Profile ScraperのPPEはprofileとabout-accountの2項目。最初のコードは1項目限定で停止。
- 公式料金・Buildをread-onlyで確認して修正。profile最大単価0.0026、15人で0.039 USD。includeAboutSection:falseで追加オプションを明示無効化。既知2項目以外は停止。
- 確認時のプロフィールBuildは0.0.705。実行の都度仕様を確認し、そのBuildをpinする。
- 旧AI出力はJSON object指定だけでCHECK_REQUIREDに停止。真の例外は旧版が保存しておらず断定不能。structured outputsに変更し、架空・実15人の分析で完走確認済み。
- 旧版はAI失敗時にプロフィールがメモリだけにあり外部は削除済み。今回一度再取得した。
- 修正版は個人情報を最小化したprofileInputsをAI前に保存、atomic JSON保存。--resume-analysisは保存済み入力から再開してApifyを呼ばない。
- --recover-missing-inputsは今回実行済み。次回同じフラグを案内しない。通常の再分析/再取得を勝手に始めない。
- .operation-lockは並列実行を防ぐ。SIGKILL後の残存を無条件に削除しない。
- 未保存のAI通信失敗は請求状態が不明の場合がある。自動retryをしない。

## 次回最初に行うこと（API課金なし）

1. このメモとdocs/DATA-GAPS.mdを読む。git statusと現在ブランチを確認。
2. 既に完了したaudienceのprofileInputsを、ユーザーMac内だけで集計する診断を作る。
   公開/非公開/取得失敗/自己紹介空/投稿件数/入力切捨て量/根拠あり/属性不明理由を、個人名なしの件数で出す。
3. 追加取得が必要な原因と、公開情報では解決不能な原因を分ける。
4. 同じ保存データを使ってUIを修正。情報充足率と分母を先に、関心タグの正規化集計を次に、個別根拠は折り畳み。自己評価100%を精度保証のように出さない。
5. 次の有料検証は対象・追加取得範囲・上限と予測改善を具体化してから案内。
6. データ充足性が足りなければ案件適合を無理に数値化しない。

## 品質・運用の未完了

- 最終確認：typecheck成功。54 tests passed、DB 5 skipped（計59）。直近CLI修正時に本番ビルドは再実行していない。以前のWeb変更時は成功。
- 外部キーなしのクラウド単体テストと、ユーザーMacでの実API検証を区別。
- DBテストはRUN_DB_TESTS=trueで、Docker起動とdb:setup後に実行する。
- 公開テスター環境は未提供。招待認証、権限、失効、rate limit、HTTPS、監視/バックアップ/復旧、外部削除失敗監視、月間予算のhard stopが必要。
- 現在のローカルDEMO_AUTHをそのまま外部公開しない。
- OpenAI/Apifyの費用実績をUIへ統合できていない（投稿コメントの費用欄にはプロフィール/AI費を含まない旨を表示）。予約・実績照合を完成させる。
- ブラウザプレビューrelayは過去失敗。ユーザーMac画面で実動確認。未実施のE2Eを成功と報告しない。

## 次回の会話開始例

「前回の15人の分析は保存済みなので、取り直さずに情報不足の内訳を確認するところから再開します。」

## 2026-11-27 再開時の追記

ユーザーが再開を指示。既存データの情報充足性を調べる `scripts/audit-audience.mjs` と `scripts/lib/audience-coverage.mjs` を追加した。
外部通信・API課金・ファイル更新なし。Mac内の最新の完了済みaudience JSONを探し、非公開/公開/対応なし、自己紹介・投稿本文不足、1500文字枠による切り捨て、根拠あり属性・関心人数を個人名なしで表示する。
保存前に削った文章やInstagram上の未取得投稿数は不明であることを明示する。
次の依存作業は、ユーザーMacでこの診断の件数を確認すること。まだ追加取得やAI再実行は案内していない。
実データの診断結果はまだ得ていない。公開情報なしが原因か入力配分が原因か断定しない。

```sh
cd ~/Downloads/reach-insight
node scripts/audit-audience.mjs
```

更新ZIPは `reach-insight-coverage-check.zip`。中身は診断スクリプト2ファイルだけで、アプリ停止・Docker起動・npmインストールは不要。

### 診断結果受領とUIの改善

2026-11-27、ユーザーMac診断で公開8/非公開7、公開で本文あり6、両方なし2、56投稿使用、1500文字枠の切り捨て0、性別判定1/15・年代0/15・関心5/15を確認。詳細はDATA-GAPS.md。
投稿者からInsights集計の提供は難しいとの回答。提供を前提にしない。

`audience-overview.tsx`を追加し、情報充足率・公開/非公開・関心タグ集計を先に表示、個別根拠はdetailsで折りたたみ、confidence百分率強調を廃止。
元のaudience JSONのprofileInputsから集計だけを計算してDBに残す。profileInputs本文そのものは取込payloadから落とす。
同一記録を再インポートするとpayloadを更新するため、再取得なしでcoverageを追加できる。created_atを変えず保持期限を延ばさない。
未インポートのcoverageはゼロ扱いにせず再読み込み案内を表示。
記録末尾の「属性未実施」等の古い文言も分析済みかどうかで切り替える。

更新ZIP `reach-insight-coverage-ui-update.zip`。既存audience JSONを再読み込みするだけで追加課金なし。
単体/HTMLテスト61成功・DB5スキップ、typecheck成功、本番ビルド成功。実ブラウザでの変更後の確認はまだ。

## 先方テスト環境へ向けた最新方針

ユーザーは非公開・投稿なし・根拠不足は不明でよいと明示。ゴールを、先方が共有URLにログインして投稿URLだけで検証できる状態と再確認。技術に不慣れな利用者のUIUXを重視する。
詳細な受け入れ条件と実装順はdocs/CLIENT-TEST.md。
今回、URL優先の任意設定入力、招待ログイン表示、production設定ガード、既存セッションの許可リスト再確認、Origin制限、Docker/Caddy/Web/worker分離構成とヘルスチェックを追加。
先方へ公開する作業はまだ行っていない。ブラウザの実データ実行は未接続で、次の主要タスク。CLIを案内し続ける方針にはしない。

共有環境用Docker imageのビルドと、コンテナ内で未設定のproduction構成が拒否されることを確認。
npm auditは12件（moderate2/high8/critical2）を報告。外部公開前の依存更新・実行時依存分離を残課題としてdocs/CLIENT-TEST.mdに明記。
ユーザーはCloudflareやTiDB等、必要なサービスの設定を自身で進められると申し出。Cloudflareでテスト用HTTPSの名前を管理し、DBは作成済みSupabase/PostgreSQLを継続する方針を説明。TiDB追加は不要。ドメイン取得/サーバー契約/秘密設定はまだ実行していない。

## ドメイン取得完了（2026-11-27）

ユーザーがCloudflareで `beino-insight.com` を購入し、画面でアクティブ/登録完了通知を確認。自動更新オン、有効期限2027-11-27、表示更新価格11.17 USD/年。
検証用ホストは `test.beino-insight.com` にする方針。DNS接続先はサーバー決定後に設定する。登録完了メールと、別途必要な場合の登録者メール認証を混同しない。
CloudflareアカウントID・連絡先・支払情報は保存しない。
サーバーは依然未契約。公式確認した候補：さくらのVPS Linux 2GB/石狩/毎月払い 1,738円/月、初期費用無料（https://vps.sakura.ad.jp/specification/）。最低利用期間3ヶ月（2026-11-11更新の公式contract-guide）、クレジットカード申込は条件付き2週間試用、終了後は本登録に移る。まだ購入を実行していない。
2GBは少人数の限定検証の出発点であり、性能保証ではない。ビルドは別環境で行うかメモリ使用量を確認する。API利用料・バックアップ等はサーバー料金と別。
Windows Serverプランや年払いの月額換算価格を案内しない。最新の申込画面の金額/試用/期間条件を確認してから契約する。

## 最重要の訂正：VPSは不要の構成へ

ユーザーから「hatching-cs/sagyo-aiはサーバー契約不要だった。今回VPS必須か」と指摘。
接続GitHubから両repoのwrangler.toml/package.jsonを実際に確認し、Cloudflare Workers/OpenNext/TiDB構成であることを確認した。今回も専用VPSを必須とする理由はないと回答し、契約案内を止めた。
最新の第一方針はCloudflare Workers + Workflows等の段階実行 + 既存Supabase。詳細・証拠・公式資料・必要な移植はdocs/CLOUDFLARE-ARCHITECTURE.md。
今のコードはまだCloudflareにそのまま配備できない。常駐whileループ、pg Pool、ローカルファイル依存を変更する必要がある。次はアダプタービルド検証から。VPS/Dockerは保留の代替案。
他プロダクトのCloudflareリソース・ルートを変更しない。既存アカウントで追加課金が不要とも未確認なので約束しない。

## 2026-11-28 JST Cloudflare移植の作業中

ユーザーは既存契約を使った実装継続とブラウザ操作を許可。追加契約・既存サービスへの影響・公開・有料実検証は重要事項として確認する。専用VPS不要。
作業ツリー未コミット：Next16.4.5/OpenNext1.20.19/Wrangler4.168.0へ更新しCloudflareビルド成功。wranglerは専用beino-insight-test、routes空、workers_dev/preview_urls false。デプロイなし。Hyperdrive用のリクエスト別pg接続とALS、mock専用Workflows雛形、ジョブ作成/再開dispatchを追加。実データWebパイプラインは未完成。Hyperdrive/Secrets未設定。
型確認成功、DBを起動して全74テスト成功。Cloudflare最終ビルド成功。wranglerラッパーのdry-run/実行時検証はまだ。runtime npm auditはhigh7（zod<4.6.6、openai経由zod、Apify経由basic-ftp等）残り、公開前に修正が必要。
Browser skillはあるが関連js/list_tabsツールが未提供。CUAで見えたのはクラウドChrome tabs空でユーザーMacではない。ユーザーは接続状態不明、その後「ポップを出せば接続を押せる」と依頼。ツール一覧再検索でも接続要求ツールなし。plugin検索Browserは別製品候補のみ。ポップ表示済み・接続済みと偽らない。ユーザー側Chrome拡張の接続画面確認が次。秘密をチャットへ送らせない。

### 2026-11-28 JST 続行結果（最新）

ブラウザ接続の追加調査は終了。ユーザーChrome拡張は有効だが、このCodexにはローカルBrowserツールがない。再読み込みや追加スクリーンショットで解決を繰り返さない。ユーザーは開発継続を指示。

Cloudflare移植はローカル実行まで成功：Next16.4.5/OpenNext1.20.19/Wrangler4.168.0、専用Worker+Workflow、Hyperdrive(pg)でHTTP health200、署名済みテスト認証→ジョブ登録200→Workflows自動進行→completed100%/架空分析42人。専用ローカル設定は.wrangler/smokeにあり無視対象、HTTP8793。実Cloudflare配備・DNS変更・実Supabase接続は未実施。初回はpg-cloudflareの接続終了後errorイベントで失敗したため、Clientにerrorリスナーを置きconnect/queryの拒否は維持して修正し、完走を確認。実行ログのsocket errorsも解消。

OpenAI7.65.0/Zod4.6.7/Vitest5.1.2へ更新、basic-ftp6.2.6/adm-zip0.6.1を間接依存override。structured-output生成と既存機能の回帰確認、型チェック成功、DB含む80テスト成功、npm audit全依存0件。Cloudflareビルドとdry-run成功。実OpenAI/ApifyのAPI回帰はまだ行っていない。

db/harden-access.sqlを追加しdb:setupへ接続。18アプリテーブルのRLS有効化とPUBLIC/anon/authenticated権限撤去。ローカルのみ適用/テスト済み。専用Supabaseへはまだ適用していない。他サービス共有DBに適用しない。

実Web分析は未接続のまま。次の主要実装：取得CLIの永続DB化、予算/月間予約・重複防止・有料開始不明時停止、URL確認UI、所有者/先方表示範囲、90日削除定期処理。次の外部依存：専用Supabaseの確認・Hyperdrive/Secrets設定をユーザーにクリック順で案内（秘密はチャットに不要）。追加課金/公開前は確認。mainへのマージ・公開はしない。

## 2026-11-27 実データWeb接続の追加（最新）

ユーザーの「続けて」指示で `/analyze` のURL→300円上限確認→チェック→開始→履歴/属性・関心集計と専用API/LiveAnalysisWorkflowを実装。外部APIは実行していない。
- LIVE_ANALYSIS_ENABLEDは既定無効。DEMO_AUTH=false/専用署名鍵/固定gpt-4.1-mini・入力.4出力1.6/キー/月間API枠300〜6000円を要求する。CloudflareのLIVE_ANALYSIS_WORKFLOWとHyperdriveが必要。
- SQL live_analyses/live_operations/live_budget_months追加、RLSも対象に。300円原子的予約、同requestKey重複と実行中同URLの再取得防止、日本時間月次API枠、完了時USD×300の円換算目安で一度だけ精算。不明課金は予約を残して手動確認。固定費別なので月額1万円は契約プラン確認が必要。
- live/pipeline.tsは既存executeProbeで投稿/コメント→プロフィール取得と外部削除、20人まで1人ずつAIへ。全有料単位の開始意図を先にDB保存し、成否不明なら再実行しない。自動retry0。AI応答を解析前に保存。投稿者本人は除外、非公開/材料なしは不明。成功時チェックポイント削除。server reportのAPI出力は集計だけ。
- ADMIN_EMAILSを新設し、旧内部APIと個別検証記録は内部担当者のみ。招待先方は `/` から `/analyze` へ。ホームSSRで認証確認。ローカルDEMO_AUTH=trueの既存デモは維持。
- Cloudflare Cron日次00:00UTC(09:00JST)で期限処理。90日データ削除、新規分析1時間以上未完了を手動確認へ。外部削除失敗の管理画面/手動再開・監視運用はまだ。
- 型チェックとDB含む87テスト成功。外部をfakeにしたパイプラインの取得〜精算、所有者排他、二重課金/曖昧開始拒否を確認。Cloudflareビルド成功、HTTPでclient内部API拒否/ホーム転送/準備中画面/無効時ジョブ未作成を確認。
- Playwright/Chromiumで375px/1440pxの2件E2E成功。費用確認・チェック・開始・結果、横幅を確認。ブラウザの新API応答はテストfixture、実APIを呼んでいない。test-results/live-375.png/live-1440.pngは架空データのみ。
- 実接続はまだ。Cloud environment statusはsecrets/runtime_variables/outbound_identitiesなし、HTTP portalなし。ローカルBrowserも使えない。秘密をチャットに要求しない。Supabase専用プロジェクトか確認する非同期質問を送信済み、未回答なら回答待ち。質問：Supabaseの「snsanalysis」は今回専用/他サービス共用/不明。既存サービスDBへ誤適用しない。
- 次は実Supabase/Hyperdrive/Secretsの安全な設定、SDK更新後の実APIで1本検証（範囲・上限を提示して事前確認）、招待ログイン/実環境E2E。公開と追加課金は未実施。ブラウザ連携の追加スクリーンショット探しを再開しない。

Supabaseの「snsanalysis」は今回のアプリ専用とのユーザー回答を受領。他サービスと共用ではない。接続操作はまだで、実際のキー/DB情報はクラウドにない。専用DBへの設定を案内するところから再開する。APIキー・DBパスワードをチャットに送らせない。

## 2026-11-28 Hyperdrive接続構成をユーザーが作成

ユーザーのCloudflare beinoアカウントで `beino-insight-test-db` を新規作成。Supabase専用snsanalysisのSession pooler、Postgres/5432/postgresを手動入力し、DBパスワードは本人が思い出してCloudflare画面へ直接入力。チャット・repoには受領/保存していない。設定画面の「この構成ではキャッシュが無効です」を確認済み。最大接続数は画面上60（soft limit）、まだ変更していない。
接続方法wrangler.jsoncのスクリーンショットでHyperdrive ID `01a91508d92d4491aa2a72c17d6c96ca` とbinding HYPERDRIVEを確認し、wrangler.jsonに反映。IDは認証秘密ではない。接続文字列/ローカルDBパスワードはwrangler設定に含めず、ガードで禁止。
Cloudflare設定作成は確認済みだが、アプリから本物のDBへのSQL実行は未確認。既存Worker/DNS/ルート変更・公開・有料取得はまだ。
次はSupabase SQL Editorでアプリ初期設定を行う。`scripts/export-supabase-setup.ts` が既存schema+RLS+default設定をトランザクション付きの `attachments/supabase-setup.sql` にオフライン出力。専用DBだけで使い、21テーブル作成/権限設定/初期設定を行う。既存設定はON CONFLICT DO NOTHINGで保持、DROP/DELETEなし、Auth変更なし。ローカルDBへ2回適用し21テーブル/RLS有効を確認。本物のSupabaseには未適用。SQL Editorを開いてもらい、用意したSQL全体を渡すところが次のユーザー操作。

### 専用Supabaseの初期SQL実行成功を受領（2026-11-28）

ユーザーがsnsanalysisのSQL Editorへattachments/supabase-setup.sql全体を貼り付けRunし、Resultsに「初期設定が完了しました」のresult行が表示されたスクリーンショットを受領。画面末尾はCOMMITとSELECT。初期設定SQLの実行成功を確認したので、同じSQLの再実行は不要。Hyperdrive経由の実アプリ接続確認とは区別する。
次はSupabase Authentication（左端の南京錠アイコン）を開いて、招待だけのログイン設定を案内。まだ公開サインアップ無効化・招待/SMTP・ログイン実テストは未確認。API/DBパスワードはチャットへ要求しない。

### Supabase認証/メール送信の画面設定（2026-11-28）

ユーザーへAuth Sign In / ProvidersでAllow new users to sign upをオフ、Confirm emailオン維持、Save changesを案内。その後ユーザーは「できた」とURL Configuration/Emails画面を提示。保存後スイッチの直接再確認はしていないので、無効化の実テストは未完了。Site URLにhttps://test.beino-insight.comを保存するよう案内し、ユーザーが保存後Emails画面へ進んだ。Redirect URLsはまだ未設定。
SMTP SettingsはEnable custom SMTPオフをスクリーンショットで確認。既存hatching.cs/sagyo.aiのpackage依存とsagyo.ai README/環境型からResend使用構成を確認。既存Resendのsagyoaiチームでsagyoai.com Verifiedをユーザー画面で確認。
ユーザーがResendへbeino-insight.com/Tokyoを追加しAuto configure操作後、Domain added / Checking DNS / Pending画面を受領。Cloudflare承認画面自体の変更範囲は確認前にユーザーが進んだので、既存ドメインへ影響なしと断言しない。新規メール送信・プラン変更は案内していない。
公開DNSのGoogle DoH照会でresend._domainkeyのTXT(DKIM)とsendのTXT(SPF)を確認。sendのMX回答も存在するが、Resend画面の期待値との一致はまだ未照合。ResendのVerified表示はこれから。SMTP専用APIキーは未作成、SMTP設定もまだ。
重要な実装残課題：招待/パスワード設定リンクの受取経路がまだない。現ログインはsignInWithPasswordのみ。招待メールを送る前にcallback/パスワード設定を実装して検証し、Redirect URLを具体的に設定する必要がある。現状態で先方への招待を送らせない。

### 招待リンク受取の実装とResend認証完了（2026-11-28 最新）

ユーザーからResendのbeino-insight.comが **Verified** になったと回答を受領。DNS公開照会ではsendのMXがfeedback.forge.rmta.net（Resend Forge）だったため、SESのMXでないという理由で誤設定と判断しない。既存sagyoai.comやproductionキーは変更していない。
専用Resend APIキーをName beino-insight-supabase-test / Sending access / beino-insight.comで作成するよう案内し、ユーザーが作成済みと回答。SMTP設定はhost smtp.resend.com / port465 / username resend / sender noreply@beino-insight.com / name Reach Insight、Passwordに新APIキー全文を入力するよう案内。ユーザー「できた」を受領したが、保存済み画面・実メール送信は未確認。キー・DBパスワードは受領していない。

`/auth/finish` に招待/回復リンク→12文字以上パスワード2回入力→ログインを実装。標準Site URLへの戻りもフラグメントを受取画面へ渡す。URLからトークンを直ちに消し、ブラウザストレージ/アプリCookieには残さない。サーバーgetUserで検証し、確認済みメールと許可リストを照合してからパスワード更新。同一トークンは一度だけ消費し、パスワード変更時に既存アプリセッションを無効化。成否不明時は自動再試行せず新リンクを案内する。既存settingsテーブルにトークンハッシュと世代情報を置くため、追加SQL手作業は不要。

型チェックとローカルDBを含む92テスト、Cloudflareビルド成功。ブラウザfixtureは5件成功：標準招待URLの転送/URL消去と不一致入力/API失敗時の再実行防止、設定成功後のログイン画面遷移、期限切れ、375px/1440pxで分析費用確認→開始→集計。Supabase認証応答・パスワード更新は単体テストで模擬し、実Supabase/SMTPは未使用。HTTPのno-store/no-referrerヘッダーと375pxのパスワード画面も確認。詳しい画面設定と実確認条件はdocs/AUTH-SETUP.md。
次はSupabase Authentication → URL Configuration → Redirect URLsへ `https://test.beino-insight.com/auth/finish` を追加するよう案内（まだユーザーの完了報告なし）。その後、専用Workerの秘密設定/実DB接続・HTTPS配備を進める。公開・プラン変更・有料実分析・先方招待は未実施で、重要事項は確認する。

### 戻り先URL登録を画面で確認（2026-11-28）

ユーザーのスクリーンショットでRedirect URLsがTotal URLs:1、`https://test.beino-insight.com/auth/finish` と一致することを確認。追加は完了しているので繰り返し要求しない。
次はCloudflare Workers & Pages → Create application → GitHub → beino-jp/snsanalysisを選び、新規Workerの設定画面へ進むよう案内。アプリ名beino-insight-test、対象ブランチcodex/prepare-live-validation、Build npm run build:cf、Deploy npm run check:cf && npx wrangler deploy。まだSave and Deployの許可・実行はしていない。公式のGit連携手順とビルド変数/実行時Secretsが別である点を確認し、docs/CLOUDFLARE-DEPLOY.mdに手順を整理した。
実行環境statusを再確認：Cloudflare/Supabaseの秘密・実行時変数・外部認証の設定はない。ユーザーのMacブラウザへ接続する手段も未提供のまま。Cloudflare画面で直接設定してもらい、チャットへキーを送らせない。初回は非公開Workerの配置と認証接続確認、HTTPS公開・本人招待・有料分析はそれぞれ条件が揃ってから扱う。

### 2026-11-29 ビルド用トークン登録が次の操作

ユーザーがCloudflare作成フォームへプロジェクト名beino-insight-test、Build npm run build:cf、Deploy npm run check:cf && npx wrangler deploy、Preview buildsオフ、Root /、NODE_VERSION24を入力済みと画面で確認。Gitブランチ欄はこのフォームに見えておらず、まだcodex/prepare-live-validationに設定できていない。mainへ未マージのままなのでデプロイを案内しない。
標準の新規ビルドトークンは多数の不要製品/全ゾーン権限を持つため、プロファイルからbeino-insight-test-buildを手動作成。対象beino全体、Workersスクリプト編集（上段の新Workers Editorとは別）、アカウント設定読み取り、期限2027-02-27/IP制限なしを概要で確認。ユーザーが作成・保存を完了したと報告。本文は受領していない。
誤案内：手動作成したトークンが作成フォームの候補に自動表示されると想定し、同じプルダウン選択/スクリーンショットを何度も要求してしまった。最終的に開いた候補はhatching-lp build tokenと新規作成だけ。ユーザーの操作の問題ではない。公式APIでユーザーAPIトークンとBuilds登録が別管理と確認。hatching-lpキーは変更/流用しない。
`scripts/register-cloudflare-build-token.mjs` を用意。標準Nodeだけで実行し非表示入力、token verify→beino照合→登録済み一覧→POST /accounts/:id/builds/tokensで既存キーを登録。秘密は保存/印字しない、同名別キー上書き・自動再試行・配備なし。新規3テスト成功、型確認成功（最終出力参照）、PTYで入力非表示成功。ユーザーの専用トークンに一時的なWorkers Builds Configuration編集（旧Workers CI編集）が必要なので次に追加を案内する。値はチャットへ送らせない。実登録はユーザーMacで行い、成功後に一時権限を外せる。ダウンロード用の同一ファイルをattachments/register-cloudflare-build-token.mjsへ用意。

### 2026-11-29 ビルド用トークンの実登録成功

ユーザーが専用トークンを編集し、検索Workers CIで表示された「Workers Builds 構成」の編集を追加・保存したと報告。その後Macで登録用mjsをダウンロードしてnode実行。非表示入力のため貼り付けが効かないと見えたが、Control+U→Command+Vを一度→Enterを案内し、「ビルド用トークンの登録が完了しました。」の出力を受領。実登録成功が確認できたので、再作成・再登録を案内しない。キー本文はチャットへ受領していない。
登録にだけ使ったWorkers Builds構成編集は、このあと外す（未完了）。元のアプリ作成画面の選択候補へ反映するには画面再読み込みが必要な可能性があるので、再読み込み時は入力済みの専用名/コマンド/Node24/Preview off/Root /を復元する。まだ登録済みトークンをUIで選べた画面は未確認。
GitHubを確認：repoはPUBLIC、default branch main、PR#1 OPEN/MERGEABLE、最新headの2つのCI verifyがSUCCESS。mainのpackage.jsonにはbuild:cf/check:cfがまだない。Cloudflare公式Build branchesは初回にrepo default branchを使用し、作成後Settings > Build > Branch controlで変更する手順を記載。作成画面にブランチ選択が見当たらないため、テスト済みPRをmainへ取り込む案をユーザーへ重要事項として確認する。確認が来るまでマージしない。Cloudflare配備/HTTPS公開/有料分析の承認とは分ける。

### 2026-11-29 mainへの取り込みを承認・実行済み（最新）

ユーザーがmain取り込みの確認に「進めてください」と回答。PR#1のhead 012cb51の2件のCI verify SUCCESSを確認後、そのSHAを指定してsquash mergeした。GitHubでMERGEDを確認し、mainのcommitは65790ce5c8130246e8c79700494d0c48f7585df6。origin/mainをfetchし、承認済みheadとツリーが完全一致すること、mainにbuild:cf/check:cfがあることを確認した。マージの再確認・再実行は不要。
以後の配置作業用ブランチをcodex/deploy-verificationとしてorigin/mainから作成。Cloudflare初回の配置元はmainで進める。Cloudflareへの実配置・ドメイン公開・有料分析は未実行、今回の承認はコード取り込みについてのもの。
次のユーザー操作：登録用に追加した「Workers Builds 構成：編集」を外して保存（他の2権限は維持）。元のアプリ作成画面を再読み込みし、登録済みbeino-insight-test-buildを選ぶ。再読み込みで入力が戻った場合の設定はdocs/CLOUDFLARE-DEPLOY.md。作成画面で登録済みキーを選んだ状態とその他設定を確認するまで、デプロイは押させない。再登録用スクリプトやトークン再作成は不要。

### 2026-11-29 初回Cloudflare配置を開始、配置コマンドの修正待ち（最新）

ユーザーがWorkers Builds構成の一時権限を外して保存したと報告。作成画面を再読み込みし、登録済みbeino-insight-test-buildが選択された画面を確認した。プロジェクト名/Build/Deploy/Preview off/Root /を復元、NODE_VERSION24も確認後、専用検証Workerへ配置する内容・公開URLと有料分析は未有効・main更新で自動配置されることを説明し、デプロイ押下を案内。ユーザーが実行し、mainのビルド#570e866eが開始した。追加契約/プラン切替は報告されていない。

実ビルドは成功したが配置段階で`no local hyperdrive connection string`。原因はWrangler4.168.0のOpenNext自動委譲：configを明示しない非dry-run deployがopennextjs-cloudflare deployへ切り替わり、そのgetEnvFromPlatformProxyがローカルHyperdrive初期化を要求した。以前のdry-runはこの委譲をスキップするため再現していなかった。
本物の外部APIを使わず、架空キー/アカウント＋ローカルHTTP403拒否サーバーで実CLIの2経路を比較。元のdeployは同じエラー、`deploy --config wrangler.json`は委譲なし/Hyperdriveエラーなしで模擬APIのWorker情報取得まで到達（API拒否で意図的に停止）。dummyキャッシュ構成なので、この明示設定でビルド済みentryを直接配置する。
次のユーザー操作：beino-insight-test → 設定 → ビルド → デプロイコマンドを `npm run check:cf && npx wrangler deploy --config wrangler.json` に変更・保存し再試行。実Cloudflareへの配置成功・DB接続・Supabaseログインはまだ未確認。他の設定変更・パスワード要求・権限の一括追加はしない。再試行もprivate worker配置の同じ範囲なので再承認は不要。新たな契約/公開/有料分析の前は確認。

### 2026-11-29 Cloudflareへの初回配置成功（最新）

ユーザーが設定→ビルド構成の右側デプロイコマンドを明示config付きに変更して保存・再試行し、ビルド#70fd5b0dの緑チェックと「成功した」の報告を受領。main、専用beino-insight-test-build、Build npm run build:cf、Deploy npm run check:cf && npx wrangler deploy --config wrangler.json、Root /、NODE_VERSIONの設定を画面で確認。ログのNode24.22.3/npm10.9.2、npm監査0件も表示。初回の配置成功として扱い、同じコマンド修正やトークン作成を繰り返さない。追加契約/プラン変更は報告されていないが利用料ゼロとは断言しない。
次はbeino-insight-testの設定→「変数とシークレット」→追加を開いてもらい、アプリ実行時のSUPABASE_URL / SUPABASE_ANON_KEY / SESSION_SECRET / ALLOWED_EMAILS / ADMIN_EMAILSをSecretとして登録する。ビルド設定にあるNODE_VERSIONとは別の領域。Secretにして後続のWrangler配備で手入力の通常varsが消えることを避ける。キー本体や署名鍵はチャット/スクリーンショットへ要求しない。まず空の追加画面を案内する。
実DBへのSQL・実Supabase認証・SMTP配信・ユーザー招待・HTTPSドメイン公開・新しい有料分析は依然未確認/未実施。コードは公開ルートなしのまま。docs修正のPR#2はdraftで、mainへの反映は手動実行時Secrets設定中の自動再配備を避けて保留する。

### 2026-11-29 実行時Secretsの登録報告とアカウント管理Issue（最新）

SUPABASE_URLとSUPABASE_ANON_KEYは、実行時設定一覧のシークレット／暗号化された値として画面で確認済み。SESSION_SECRETはMacで生成して値を表示せずコピーする手順を案内し、ユーザーから登録完了報告を受領。ALLOWED_EMAILSとADMIN_EMAILSも本人のメールをシークレットで登録するよう案内し、完了報告を受領した。実際の秘密値は受領していない。後者3項目の一覧・実DB接続・ログイン・実メール配信はまだ未確認。Deployを途中で押したことだけを理由に正しいSUPABASE_URLを消す必要はなく、そのまま維持する案内で解決した。

ユーザーが「先々はプロダクトの管理画面からやれるようにissueを書いて」と明示依頼。既存Issueがないことを確認し、Issue #3 https://github.com/beino-jp/snsanalysis/issues/3 を作成。管理画面からの招待、既定クライアント権限、権限変更、停止、DBへの許可リスト移行、既存セッションへの反映、最後の管理者保護、監査、再デプロイ不要を受け入れ条件に記載した。機能実装・実招待送信は未実施。インフラ接続は初回中心だが、現状の利用者追加には手動招待と許可リスト更新が毎回必要なことを説明する。

次は実行時シークレット5項目の名前と種別を値が伏せられた一覧で確認し、認証接続とHTTPS公開の準備を進める。mainへの反映は引き続き保留し、PR#2のdraftブランチだけへ記録する。公開ルートなし／実API分析なしは継続。

### 2026-11-29 HTTPS接続の確定直前（最新）

実行時設定一覧の画面でADMIN_EMAILS / ALLOWED_EMAILS / SESSION_SECRET / SUPABASE_ANON_KEY / SUPABASE_URLが全てシークレットとして存在すること、専用2WorkflowとHyperdriveのバインディングを確認した。値・実認証・実SQLは未検証。

Workerのドメイン画面は標準URL2つがオフ、Custom Domainなし。追加UIの最初の入力はゾーン検索であり、完全なtest.beino-insight.comを入れる案内は誤りだった。同一beinoアカウントのドメイン一覧でbeino-insight.comがアクティブと確認し、再購入・再オンボードはしていない。親ゾーン選択→サブドメインtest→有効化対象「本番」の画面まで到達した。「本番」は検証用Workerの通常版で、追加ボタンはまだ未押下。

次の自動配置でドメイン設定を維持するため、draftのPR#2へwrangler.jsonのcustom_domain test.beino-insight.comと厳密な許可ガードを準備。標準URLは無効のまま、空routes（初回非公開）も許容するが、親ホスト・wildcard・他ホスト・追加パラメータは拒否。設定／セッションアクセスの6テストとcheck:cfが成功した。mainへは未反映、公開変更は未実行。ユーザーへログイン画面が外部公開されることと許可アカウント限定であることを説明し、公開承認を得てから追加確定・main反映を進める。カスタムドメインのAPI権限不足は実エラーで必要範囲を確認し、黄色い一覧の一括付与はしない。

明示configのWrangler dry-runも成功し、82静的ファイル・専用バインディングを含むパッケージ作成を確認。ホスト環境のグローバル設定ディレクトリ不足はXDG_CONFIG_HOMEとWRANGLER_LOG_PATHを/tmpの専用パスへ向けて解決した。実アップロード・ルート反映・認証接続の成功を示すものではない。PR#2は現範囲に合わせてタイトル／本文を更新、draftを維持。

### 2026-11-29 検証ドメイン公開を承認、PR#2をmainへ反映（最新）

ログイン画面のインターネット公開、許可アカウントだけが分析画面を使える範囲を説明した確認に、ユーザーが「はい」と回答。ドメイン追加の確定を案内した。再承認は不要。同じ承認範囲のPR#2をreadyにし、head 3dfe455のCI verify 2件がSUCCESSであることを確認、SHAを指定してsquash merge。GitHubでMERGED、main f7ad83d3c3d5efb7bd05932f0b4fd9792f01efc7を確認し、origin/mainとのツリー一致も確認した。main更新はCloudflare Git連携の自動配置対象だが、その実配置結果は未確認。

続きの作業はorigin/mainから作ったcodex/public-login-verification。ユーザーのドメイン追加確定・DNS/TLS・実ログイン画面表示はまだ未確認。実行環境からのHTTPS確認はCONNECT proxy 403でHTTP応答に到達せず、アプリの403として扱わない。環境statusはnetwork unrestricted/enforcedであり、アプリの稼働／障害を判断する材料にはならない。ユーザー側でURLを開いた画面とCloudflareの配置結果を確認する。追加の契約・実メール招待送信・有料分析はまだ実行していない。

### 2026-11-29 実招待メールからのパスワード設定失敗を調査（最新）

ユーザー画面でtest.beino-insight.comのログイン画面表示を確認した。本人の手動操作でSupabase Users → Add user → Send invitationを案内し、招待メールからパスワード設定画面まで到達。その後「設定を完了できませんでした」、通常ログインも失敗した画面を受領。メール配信と公開HTTPS表示は確認できたが、パスワード設定・DB接続・ログイン成功は未確認。実行環境からもGET /loginがHTTP200となった（以前のCONNECT403は解消）。1Passwordの保存候補はアプリの認証成功を意味しない。

原因を推測して秘密設定を入れ替えず、認証処理の段階を特定する診断を実装中。現コードは認証設定、Supabase認証、許可メール、DB接続の例外を全て同一画面メッセージへまとめており、サーバーログもなかった。固定AUTH_FLOW_FAILED / operation / stage / reasonのみを出し、例外本文・メール・パスワード・トークン・接続文字列を残さない。Workers Logsのアプリログを有効、invocationログ/traceを無効、URLクエリを削除する設定を準備した。画面の認証エラーは従来通りで情報を増やさない。実原因は診断後に特定する。

公開済みのGET /api/healthを一度実行しHTTP200 / status okを確認。現行実配置での基本設定検証とHyperdrive経由のSELECT 1は成功している。settingsテーブルの読み書き・Supabase認証・パスワード更新の成功まで示すものではない。診断追加の13テスト・型チェック・check:cf・Cloudflare向けビルドは成功した。OpenNextビルド時のローカルWranglerログパス警告は配備/認証の原因ではなく、ビルド自体は完了。

診断用PR#4 https://github.com/beino-jp/snsanalysis/pull/4 を作成・添付。最終head 62d3dfbのCI verify 2件がSUCCESSであることを確認し、SHA指定でsquash mergeした。mainは7ed3d619ce1a9831fe7a197b71419c01b7bd8b03、最終headとのツリー一致も確認。Wrangler dry-runも成功。現在はorigin/mainからcodex/auth-failure-investigationへ進んだ。新しいCloudflare実配置の結果・診断ログはまだ未確認で、ログイン障害が解消したとは言わない。

次はユーザーにCloudflare → beino-insight-test → デプロイの最新ビルドを確認してもらう。失敗ならそのエラーを先に解決する。成功したら本人の既存Supabaseユーザー向けに新しいパスワード回復リンクを手動送信してもらい、一度だけ設定を試す。招待済みユーザーを作り直さず、同じ招待リンクを再利用しない。失敗したらObservability → LogsでAUTH_FLOW_FAILEDのJSON行だけを確認し、stageに対応する原因を特定する。ログにない原因を推測して秘密値を入れ替えない。ユーザーのパスワード／JWT／Cookie／キーは受領しない。新たな実メールの自動送信や有料分析は実行していない。

### 2026-11-29 パスワード変更の実行環境エラーを再現・修正（最新）

ユーザーがCloudflareの最新バージョンcafe04eb／PR#4の「準備完了」を確認。本人のSupabaseユーザーは存在し、確認済みになっている。詳細画面のReset password → Send password recoveryから新しいリンクで一度だけ設定を試したが、同じエラーとなった。パスワード文字列がチャットに貼られたため、値は一切コード/記録へ転記せず、今後は使わず1Passwordで別のものを生成するよう案内した。長さはアプリの12〜128文字の条件内で、長さを原因と決めない。

ObservabilityのEventsメニューにLogsという項目があるとの案内は誤り。実際の候補はEvents / Invocations / Traces / Flamegraph / Visualizations。Eventsのまま右上を最後の24時間に変更・更新するとエラー1件が表示された。JST03:39:56の行を開いた画面でoperation=password_setup / stage=password_update / reason=UNCLASSIFIEDを確認。招待検証・許可メール・DBのセッション世代更新とリンク消費トランザクションは既に通っているので、それらを再設定させない。

workerdの実fetchをローカル模擬サービスだけへ接続して比較すると、redirect:errorは「followまたはmanualのみ対応」というTypeErrorとなり、manualではHTTP200になることを再現。これが本番コードの失敗段階と一致した。通信処理をpassword-update.tsへ分離し、manualで送信／非2xxを拒否する修正を準備。Bearer・パスワードを転送先へ送らず、自動再試行しない。実ヘルパーをTypeScript変換してworkerdで実行する回帰テストを追加し、成功、302/307転送拒否、400/503失敗、各1リクエストを確認。Miniflareは既にWrangler依存の同一バージョンをテスト用の直接devDependencyとして明示（新規バージョン変更なし）。型チェックと関連16テスト成功。実際のSupabaseパスワード更新成功は修正配置後の本人確認が残る。

修正PR#5 https://github.com/beino-jp/snsanalysis/pull/5 を作成・添付。Cloudflare向けビルドと明示configのWrangler dry-run成功。最終head d7dbf84のCI verify 2件がSUCCESSであることを確認し、SHA指定でsquash mergeした。mainは078a0a1cc147867584aee72688dbd1203679aa3f、承認対象headとのツリー一致も確認済み。続きはorigin/mainからcodex/verify-password-fixを作成した。自動Cloudflare配置の成功と実パスワード設定成功はまだ未確認。

次はCloudflareの最新「Cloudflareで失敗するパスワード変更通信を修正 (#5)」が準備完了になってから、本人のSupabaseユーザー詳細 → Reset password → Send password recoveryで新しいメールを送り、その新リンクで一度だけ設定する。チャットに貼ったパスワードは再使用せず1Passwordで別のものを生成してもらう。元の招待や回復リンクを再利用しない。成功ならログアウト／再ログインと権限を確認、失敗なら新しいAUTH_FLOW_FAILEDのstage/reasonを確認する。外部への実メール送信やパスワード設定はユーザーが自分の画面で行い、こちらでは秘密値を受領・利用しない。

### 2026-11-29 本人のパスワード設定からログイン成功（最新）

ユーザーが「できたよ」と回答し、reachinsight管理者ダッシュボード、MOCK MODE、モックデータ・外部API課金なしの案内、ジョブ0件の画面を提示した。PR#5の修正後の回復リンクによるパスワード設定からアプリセッション発行と管理者画面への到達が成功したものとして扱う。パスワード値は受領しない。mockは分析データとプロバイダーの設定であり、DEMO_AUTH=falseの実認証は通っている。招待／回復リンクを再発行する手順や秘密設定のやり直しを繰り返さない。

次は画面左下のログアウトアイコン（ソースでtitle=ログアウト、POST /api/logout）からログアウトし、本人のメールと新しく設定したパスワードで通常ログインできることを確認する。まだ通常の再ログイン、期限切れ/許可外メール/クライアント権限の実環境確認と分析ジョブ完走は未確認。有料プロバイダーの有効化や新しい実データ取得は実行していない。利用者管理はIssue#3に記録済み。

### 2026-11-29 ログアウト後の通常ログインも成功（最新）

ログアウトしてメールと新しいパスワードで入り直す操作を案内し、ユーザーから「入れた」と成功報告を受領した。招待／回復リンクに頼らない通常ログインも確認できたため、ログイン障害の対応は完了として扱う。次は既存モックモードで分析ジョブを開始し、Cloudflare WorkflowとDBを通じた結果表示までを実配置で確認する。ダッシュボード中央「デモ分析をはじめる」から入力画面を開く。実データ取得や有料APIの有効化は別の未実施事項。

### 2026-11-29 公開環境のモック分析結果を確認（最新）

ユーザーがダッシュボード → デモ分析をはじめる → デモURLを使う → 見積もり確認へ進み、推定コスト$0.00／モックデータのため無料の画面を確認後、分析を実行した。結果画面で取得ユーザー42人、分析済み公開アカウント37人、鍵アカウント5人と、性別・年代・関心・クロス集計が表示された。モックのジョブ作成から結果表示までが公開環境で動くことを確認した。表示値は架空データであり、実際の人口属性の判定可能率や取得精度を示さない。実データ分析はまだ実行していない。

次は実データ分析の接続準備。キー本体を求めず、ApifyとOpenAIのAPIキーの保管状況だけを質問した。WorkerにAPIFY_TOKEN / OPENAI_API_KEYをシークレット登録する段階ではLIVE_ANALYSIS_ENABLEDを有効化しない。DATA_PROVIDER/LLM_PROVIDERは既存mockのまま、実データ専用/analyze経路を使用する。開始には別途、確認済み単価・月間API予算・実行スイッチが必要。実行直前には投稿1本・コメント最大20・プロフィール最大20・1回300円予約枠の具体的な対象/費用を提示する。過去に実取得済みの投稿を無条件に再取得しない。月間枠は現コードで300〜6000円、固定費込み月額1万円の達成は契約/請求条件の確認が残る。

待機中に実データ用の公開仕様を読み取り確認した（取得実行・有料API呼び出しなし）。Apifyの公開Actorメタデータとlatestビルドに対し、既存validatePricing/validateBuildを適用。投稿apify/instagram-scraper（0.0.884）、コメントapify/instagram-comment-scraper（0.0.699）、プロフィールapify/instagram-profile-scraper（0.0.711）が全て通過した。課金イベントはresult、comment、profile/about-accountで既知仕様と一致。プロフィール追加About取得はfalseを維持する。これは公開仕様の確認時点の結果であり、実行時にも再検査・Build固定が必要。ユーザーの契約残高や実請求を確認したものではない。

OpenAI公式モデル仕様 https://developers.openai.com/api/docs/models/gpt-4.1-mini で入力$0.40/出力$1.60（各100万tokens）の表示を確認。既存の価格ガードと一致するが、モデルはDeprecated表示。公式 https://developers.openai.com/api/docs/deprecations にはGPT-4.1 miniの停止日2027-01-14、推奨置換gpt-6-lunaが掲載されている。現日付2026-11-29では停止日前だが、長期提供前のモデル移行と費用・構造化出力の回帰検証が必要。キーのモデルアクセス権はまだ未確認。自動で別モデルへ切り替えたり、新モデルの料金を推定で設定したりしない。

### 2026-11-29 実データ用APIキーの登録報告と少量検証の準備（最新）

ユーザーがApify/OpenAI両方のキーを持っていると回答。Cloudflare → beino-insight-test → 設定 → ランタイム変数とシークレット、プロダクションにAPIFY_TOKEN / OPENAI_API_KEYをシークレットで登録するよう案内し、「登録できたよ」を受領。値は受領していない。実行スイッチはまだ有効化していない。

次の対象について「前回送ったものでいい」と回答。公開ソースではなく既存のignored .live-test.local.jsonのpostUrlを読み、前回URLを確認できた。ユーザーにURLを再送させる必要はない。実URLや実データをこのメモ／GitHubへ追加しない。既存Macの分析済み結果は保存済みのまま、今回はクラウドの/analyze経路の小規模動作確認という目的・再取得範囲・費用を実行前に提示する。

手入力を減らすため、月間API検証枠300円・既存モデルgpt-4.1-mini・入力0.4/出力1.6 USD per millionをwrangler.varsへ追加する準備を進める。ガードは現在の検証値と一致を検査し、キーやLIVE_ANALYSIS_ENABLEDのvars追加は拒否する。実行スイッチがない限り、キーが揃っていてもliveLimitsで無効になることをテストする。Secretでの有効化は対象／費用の確認後に扱う。

予算・モデルの準備PR#6 https://github.com/beino-jp/snsanalysis/pull/6 を作成・添付。check:cf、型チェック、関連4テスト（ローカルのDB2件はスキップ）、明示configのWrangler dry-run成功。最終head dc2b7edのCI verify 2件でDBを含む全検証がSUCCESSとなったことを確認し、SHA指定でsquash mergeした。mainは274675f681daba90f254afb0ace7ae03c08444ea。対象headとのツリー一致を確認し、origin/mainからcodex/live-pilot-verificationを作成した。Cloudflare自動配置の完了はまだ画面で未確認。実行スイッチは無効のまま。

次は、保存記録の前回投稿1本を使いクラウド/analyzeの実行経路を確認するため再取得すること、返信を除くコメント最大20・プロフィール最大20・いいねユーザー一覧対象外、1回300円予約／月間API枠300円の具体的な範囲を示して有料検証1回の確認を得る。この時点では有料検証の承認待ちで、URLの指定は受領済み。承認後は同じ費用確認を再要求せず、最新PR#6の配置成功→LIVE_ANALYSIS_ENABLED=trueをプロダクション実行時Secretに追加→/analyzeから対象URL／費用確認／一度だけ開始へ進める。実URLはignored .live-test.local.jsonだけを参照し、公開ソースへ転記しない。

### 2026-11-29 クラウドの有料検証1回を承認（最新）

前回投稿をクラウドで再取得する目的、投稿1本・返信除外のコメント最大20件・プロフィール最大20人・いいねユーザー一覧は対象外、1回300円枠／月間API枠300円・利用量に応じた実費を示して確認し、ユーザーが「どうぞ」と回答した。今回の有料動作確認1回は承認済み。同じ対象／費用の確認を再要求せず、必要な有効化と画面操作を進める。実行した証拠はまだないため、開始済み／完了済みとは扱わない。

次の本人操作はCloudflare最新PR#6の配置が準備完了になってから、設定→ランタイム変数とシークレットのプロダクションへLIVE_ANALYSIS_ENABLED=trueをSecretとして追加してデプロイする。その後 https://test.beino-insight.com/analyze を開き、ignored記録の前回投稿URLで対象・費用を表示、既に承認された条件との一致を確認して一度だけ開始する。ブラウザ内の確認チェックは製品の実行操作であり、新たな費用承認をユーザーへ重ねて求めるものではない。停止／成否不明なら自動再試行せず予約と課金状況を調べる。

### 2026-11-29 初回クラウド実分析が停止、Apify通信を調査（最新）

ユーザーが実行スイッチ登録完了を報告後、/analyzeで承認済み投稿の対象・費用確認と一度だけ開始するよう案内。ユーザー画面でJST04:29:39作成の分析が「管理者の確認が必要」「処理を停止しました。費用と保存状況の確認が必要です」となっていることを確認した。今回は実開始を試みた記録が存在する。完走や費用0とは扱わず、再実行を止め、300円予約を維持する。承認範囲は同じ検証1回のまま。

Apify Runsの確認場所が分からないとの回答後、ユーザーがPersonalアカウントのRuns画面を提示。「No Actor runs.」、累計Usage $0.16 / $5.00。履歴が空でも、既存コードは外部Runを削除するため、今回の費用0を証明しない。累計を今回分として説明しない。キー登録先のアカウント一致や実費はまだ未検証。

実SDKをesbuildで束ねてworkerdへ載せ、全外部送信をローカル模擬サービスへ閉じて再現。現行ApifyClientのNode/proxy-agent経路は最初のHTTPS GETで `Protocol https not supported / expected http` のTypeErrorとなり、外部送信0回だった。fetch adapterだけへ切り替えるとSDKがArrayBufferを空と判定してresponse.dataを失う別問題も再現。fetch adapter＋manual redirect＋ArrayBufferをBufferへ正規化する専用liveクライアントに変更し、HTTPSメタデータ取得、cap/build付きPOST、ページング、DELETE、302/401/429/503の転送・retry拒否がworkerdで成功。CLI/旧プロバイダーのNodeクライアントは変更しない。実SDK回帰テストのためesbuildは既に入っている同一0.28.2を直接devDependencyに明示した。

併せて管理者専用 /admin/live-status を準備。本人の最新分析だけをSELECTし、状態、取得・プロフィールRun記録件数／ID保存件数、判定済み人数、未確定AI応答の有無、操作段階を表示する。個別データ・URL・キー・Run IDの値は表示せず、再開ボタンや予約解除は付けない。現在の停止が本当に有料開始前かは、実環境の保存状態をこの画面で照合してから判断する。Workflowsには固定LIVE_FLOW_FAILED／段階／理由コードのログを追加し、生のSDKエラーはステップへ残さない。修正配置だけで停止済みWorkflowを再起動しない。

修正PR#7 https://github.com/beino-jp/snsanalysis/pull/7 を作成・添付。型チェック、関連16テスト、Cloudflare向けビルド、明示configのWrangler dry-run成功。最終head 9f692d5のCI verify 2件でDBを含む全検証がSUCCESSとなったことを確認し、SHA指定でsquash mergeした。mainは48ebdc82fd9087d2007dc352d50b73f85e56d828、対象headとのツリー一致も確認。続きのブランチはorigin/mainからcodex/live-stop-verification。今回のApify料金や停止分析の実保存状態は未確認のままで、予約を解除したり新たな実行を起動したりしていない。

ユーザーにはApifyのRuns画面で場所が合っていること、No Actor runsの表示と累計$0.16を今回の費用と同一視しないことを説明済み。次はCloudflareの最新PR#7が準備完了になった後、https://test.beino-insight.com/admin/live-status を本人の管理者ログインで開いた画面を確認する。特に取得段階created/ready、Run記録0、AI応答なし、operationsのacquire:startedだけかを見る。これは状態確認であり再実行ではない。再開実装はまだなく、既存Workflowが元バージョンを保持する点や外部実行記録を確認せずに古いWorkflowの再実行・記録削除・予約解除を案内しない。

### 2026-11-30 開始前の停止を実保存画面で確認、同じ予約での復旧を準備（最新）

ユーザーがPR#7のCloudflare配置成功を提示。バージョンc658fa35・トラフィック100%、build94a74564、main48ebdc8が準備完了であることを確認。続いて /admin/live-status の本人画面で、11月29日04:29:39の分析がmanual_check_required、取得段階created、投稿/コメントRun記録0・ID0、プロフィールRun記録0・ID0、判定0人、未確定AI応答なし、操作acquire:startedだけ、予約300円/利用額未確定を確認した。外部start前にRun記録を永続化する順序と一致しており、公開SDKメタデータの確認段階で止まった状態と整合する。実例外の本文は確認していないため、HTTPS SDKエラーと断定しない。Apify累計$0.16を今回分と説明しない。

同じ有料検証1回は承認済み。新しい費用確認を求めず、同じ分析・投稿・予約での限定復旧を準備した。完全な空の初期チェックポイントだけを許し、旧Workflowのerrored/terminated確認後にDBロック下で再照合。旧acquire意図を改名して残し、一度限りの再開意図を保存して、新しい決定的IDのWorkflowを一度だけcreateする。旧インスタンスrestart、開始記録の無条件削除、予約の解除/追加、別分析登録は行わない。管理者・Origin・所有者・実行スイッチ/単価・同じ予算月をサーバーで検査。createの成否不明では再試行も実行中の可能性がある処理の停止も行わず、予約を保持する。

管理者本人の状態確認画面に「同じ分析を再開する」を追加し、ボタンなしのGET/更新は実行しない。既存予約300円、コメント最大20・プロフィール最大20、登録済み投稿を明記。二重クリックはDBでも防ぐ。外部開始済み/成否不明/後段や別月の分析は復旧対象にしない。一般の途中再開や返金の実装ではない。

専用のローカルPostgreSQL17と外部を模したWorkflow bindingを使い、並行再開一件・予約維持・所有者/管理者/Origin制限・開始記録/保存状態の競合・稼働/不明な旧Workflow拒否・create応答喪失で再発行しないことを検証。全128テスト、型チェック、Cloudflareビルドが成功。月跨ぎ拒否追加後の関連17テストも成功。公開環境の復旧と実データ完走はまだ実行していない。

復旧PR#8 https://github.com/beino-jp/snsanalysis/pull/8 を作成・添付。最終head b15f2a1のCI verify 2件がSUCCESS（DB含む全128テスト）であることを確認し、SHA指定でsquash mergeした。mainはc8c8f62228eccba6bd3d7cb3f1dd6a77f5b9ba21、対象headとのツリー一致を確認。続きはorigin/mainからcodex/verify-live-recovery。ローカル検証用PostgreSQLコンテナは停止・削除済み。CloudflareのGit連携による実配置はこの時点で確認中。有料APIや再開POSTはまだ実行していない。

公開環境の復旧エンドポイントを読み取りGETだけで確認し、main反映前のHTTP404からHTTP405（POSTのみの新設ルートが存在）へ変わったことを観測。Cloudflareへ新しい復旧ルートが配備されたことを確認した。認証Cookieなし・架空IDへのGETであり、再開POSTや有料APIは実行していない。次は本人が /admin/live-status を更新し、下部の「同じ分析を再開する」を一度押して /analyze の既存履歴から進行と結果を確認する。旧Workflow状態などのサーバーガードにより拒否された場合は再操作せず、LIVE_FLOW_FAILED stage=recoveryの固定理由コードを調べる。ボタンがない場合も、新規分析登録やDB記録削除は案内しない。

### 2026-11-30 クラウド実分析の完了と関心タグ検証の修正（最新）

本人が同じ分析の再開操作後に /analyze の「分析完了」を提示。取得コメント15件/15人、投稿者本人を除く対象15人、性別は女性1/不明14、年代は不明15、非公開7/材料不足2、関心根拠あり6人、利用額の円換算目安20円を確認した。Cloudflareから実取得→プロフィール→AI→精算→集計表示まで完走した初回検証として扱う。再取得・再分析はしない。表示は取得コメントの一部であり、投稿全体/いいね全体の属性精度を示さない。サービス請求額そのものや無料枠の消費との対応は未照合。

結果に除外対象の関心カテゴリpoliticsが混入していた。既存プロンプトだけでは制約にならず、groundPersonは根拠引用/自己評価の検証のみで関心文字列を許していた。政治・宗教・健康等の既知の対象外語を英日/全角正規化で照合し、ラベル/理由/引用に含まれる該当findingを除外する共通処理を追加。自由作文の説明も許可された関心だけから再構成する。新規のgrounding/検証JSON取込だけでなく、保存済みlive結果の読み取り集計でも適用し、interestPeopleを除外後に数え直す。元のDBレポートを直接書き換えたり、実APIを再実行したりしない。意味を完全に判定する仕組みではなく、既知の対象外表現に対する防御。英語関心の翻訳/同義語統合は別課題。

修正PR#9 https://github.com/beino-jp/snsanalysis/pull/9 を作成・添付。最終head dafcf06のCI verify 2件がSUCCESS、DBを含む全133テスト成功を確認し、head指定でsquash merge。main cbf1c2f8a1ea91ebb1f8a76fc4729dc855d9100eと対象headのツリー一致を確認した。関連18テスト・型チェック・Cloudflareビルド・明示configのWrangler dry-runも成功。型チェックはNextの生成ファイルと競合しないようビルド完了後に順番に確認した。続きはorigin/mainからcodex/live-result-followup。対象外タグ除外後の本人画面での関心人数は未確認で、提示画面の6人は修正前の人数。完了済み分析の再取得/再分析は一切実行していない。

main反映前に取得した公開/loginのNextビルドIDと、反映後の公開/login（キャッシュ回避したGET）のビルドIDが変わったことを観測し、新しいWebビルドへの更新を確認した。本人の分析結果APIは認証が必要なため、修正後のタグ/人数の実表示はここでは直接読んでいない。全テストでは既存レポートの読み取りにも除外が適用され、元の取得人数/費用が維持されることを確認。本人は今の/analyzeページを更新するだけでよく、分析開始を再度押す必要はない。有料検証1回は完了したため、新しい取得は別の明示指示があるまで行わない。

### 2026-11-30 一次ゴールを再確認、先方テストの準備を進めた（最新）

ユーザーが「今回の一次ゴールに対して進みたい」と指示。一次ゴールを先方が共有URLから投稿URLだけで実分析を試せることと再確認し、先頭にも固定した。テスターは指定されたが「招待はまだ送らない」と明示されたため、宛先はignored .client-test.local.jsonへ保存し、招待送信・実ユーザー作成・許可リスト変更は未実施。実メールがGitの追跡ファイルにないことを確認した。送信再開の指示があるまで実行しない。

先方向け結果画面を実装。対象/非公開/材料不足、性別・年代・関心の根拠あり人数、全対象者を分母にした割合を整理し、取得数値を折りたたんだ。英語の既知タグは日本語表示名へそろえ、同じ人の同義タグは一人として集計。未知の表記を推測で翻訳しない。保存済み結果の読み取りで適用し、再取得しない。CLIENT-TEST.md / TEST-ENVIRONMENT.mdを現在のCloudflare構成へ更新し、CLIENT-HANDOFF.mdに短い利用手順を用意した。

現在は月間枠300円に対し一度に300円を予約するため、今回20円精算後の残り280円では次の実行が入らない。予算を増やさず、quoteで利用可能かを読み取り確認し、不足なら開始前にチェックと開始ボタンを無効にする。予約の最終判定は従来のトランザクションのまま。次の有料検証や月間枠の変更は別途確認する。

ローカルworkerd/PostgreSQL/架空の非管理者セッションでPlaywright5ケース成功：375px/1440pxのURL→確認→結果→再読込で追加開始なし、他者の履歴/管理者API/復旧の拒否、失効/別Origin拒否、枠不足で開始しないこと。両サイズの画面を画像でも確認。有料APIはブラウザのテスト応答に置換し、fixtureのLIVE_ANALYSIS_WORKFLOW bindingを空にして実起動できなくした。実Supabaseの先方招待/ログインを試した証拠ではない。ローカルWorkerとPostgreSQLは停止済み。

PR#10 https://github.com/beino-jp/snsanalysis/pull/10 を作成・添付。head e8db751のCI verify2件がSUCCESS、DB含む全137テスト成功を確認し、SHA指定でsquash mergeした。main85c65f20a539d43320347edf4166844ba603aed2と対象headのツリー一致を確認。型チェック、Cloudflare向け最終ビルド、明示configのWrangler dry-run成功。続きはorigin/mainからcodex/client-handoff-ready。

公開/loginのビルドID更新と、配信CSSに新しいlive-summary-grid/live-coverage-gridが含まれることを確認し、新しいWeb画面の配置を確認した。認証済みの本人結果をこちらから読み直したり再分析したりしていない。残る一次ゴールの確認は、承認された利用枠と招待送信再開後の実際の先方アカウントでの初回ログイン・操作。送信保留中はこれを完了扱いにしない。固定費込み月額1万円や運用上のバックアップ/削除実績は別の未確認項目。


### 2026-11-30 利用枠の調整を承認、PC利用を基本に指定（最新）

ユーザーが「調整は進めてください」と指示したため、月間管理枠を600円、1回の上限/予約を300円のままにする調整を進めると説明した。続いて基本はPC利用でよいとの指定を受領。招待送信の保留を解除する指示ではなく、実ユーザー作成・許可リスト変更・招待送信・追加の有料取得は行わない。

wrangler.jsonと配置ガードを600円へそろえ、確認済み以外の月間額/モデル/単価は引き続き拒否する。既存の使用額・予約・完了済みレポートは書き換えない。ローカルPostgreSQLのテストで使用済み20円を残して次の300円を予約でき、競合する二件目は月間枠超過で拒否されることを確認する。これは架空データの予約試験で、プロバイダーは起動しない。

利用枠調整PR#11 https://github.com/beino-jp/snsanalysis/pull/11 を作成・添付。head31deeefのCI verify2件がSUCCESS、DB含む全138テストと本番ビルド成功を確認し、SHA指定でsquash mergeした。main102838ceb974a4ce6fd4de2db29a3e24adfe9a36と対象headのツリー一致を確認。関連8テスト、型チェック、check:cf、Wrangler dry-runも成功し、dry-runの配備変数で600円を確認した。ローカルの予約テストは架空データだけで実施し、実際の分析開始/予約追加や台帳リセットは行っていない。検証用PostgreSQLコンテナは停止済み。続きはorigin/mainからcodex/verify-client-test-budget。


公開/loginのNextビルドIDが変更前から更新されたことを確認し、600円設定を含む新しいビルドの配置を確認した。認証済みの実見積もりAPIや実台帳は直接読んでおらず、次の分析・予約追加・再取得も行っていない。本人が次に対象を確認する際は、従来の残高20円に対して600円枠が適用される設定。招待の保留とPC基本の方針は維持し、残る一次ゴールの確認は、送信再開後の実際の先方アカウントでの初回ログインと操作。月600円はアプリ側の管理枠であり、新しい月額契約や600円の決済ではない。


### 2026-11-30 招待保留中に共有ログインの連続試行制限を強化（最新）

ユーザーが「他に進められることはあるか」と依頼。先方テスト前に進められるログイン制限を確認したところ、既存はX-Forwarded-Forをキーにしたプロセス内Mapだけで、再起動/分散実行で制限が消える方式だった。既存settingsを使うDBの固定窓カウンタへ置き換える。招待・有料分析・追加契約・キー設定は行わない。

10分間にメールごと10回、接続元ごと30回。IP→メールの順でDBのUPSERTを行い、並列でも上限を超えない。成功した試行も数え、成功時に制限を解除しない。Cloudflareの接続元メタデータを使用し、任意のX-Forwarded-Forは信用しない。識別値は既存SESSION_SECRETでHMAC化し、回数とUTC期限のみを保存する。制限時は429/Retry-After、DB等で制限を確認できない場合は503でSupabase認証とCookie発行に進まない。API返却はno-store。非本番のローカルDEMO_AUTH=trueだけ対象外。

PCログイン画面に再試行までの残り時間を表示。タブ休止後も経過時刻から再計算し、待ち時間終了だけでは認証を自動再送しない。期限切れカウンタは既存Cronの期限処理で削除し、セッションやパスワードリンク消費記録は維持する。初期SQLの再実行や新しいテーブルは不要。

ローカルPostgreSQLを含む全149テスト、型チェック、Cloudflareビルド、明示configのWrangler dry-run成功。ローカルworkerdへの空入力31回で最初の30回が401、31回目が429になり、X-Forwarded-Forを替えても同じカウンタで拒否されることを確認。空入力なのでSupabase認証は呼ばない。PCブラウザでは429後の待ち時間/時間経過後の再試行可能状態/自動送信なしを確認。WranglerのローカルHTTPプロキシはOriginのスキームを下げるため、偽設定だけに適用できるtests/fixtures/cloudflare-local-entry.mjsでTLS終端を再現した。本番のOriginチェックは緩めていない。

PR#12 https://github.com/beino-jp/snsanalysis/pull/12 を作成・添付。head33c6de3b88b005596271c5cf370745b67bc27673のCI verify2件がSUCCESSとなり、SHA指定でsquash mergeした。main6ed194962aab022d950aeba4fe69e303a01218eeと対象headのツリー一致を確認。最終の待ち時間処理変更後もCloudflareビルド、型チェック、Wrangler dry-run、PCの再試行表示テストが成功。既存クライアントの権限/セッション失効テスト2件も成功。続きはorigin/mainからcodex/verify-shared-login。ローカルWorkerとPostgreSQLは停止済み。招待・実ユーザー作成・許可リスト変更・追加の有料分析は行っていない。

公開/loginのNextビルドIDが旧ビルドから更新されたことを観測し、配置を確認。新しい/api/loginへ正しいOrigin付きで空JSONを一度だけPOSTし、HTTP401・Cache-Control:no-store・Cookie発行なしを確認した。共有DBの制限処理が実環境で成功し、その後の入力検証で拒否された結果。空入力なのでSupabase認証や分析APIには進まず、一件の期限付きHMAC接続元カウンタだけを記録する。実パスワードや先方セッションでの検証ではない。最初のPython標準HTTPクライアントのGETは403だったが、curlで公開ページのGET200を確認してから配置監視を続行した。招待の保留は維持する。

### 2026-11-30 録画レビュー用の共通画面と無料デモを準備

ユーザーは「テスト環境のUI/UXを本人がPCで画面録画し、お客さんに見せてOKが出たら本番を作る」と順序を明示し、実装継続を指示した。先方の招待は直近の必須条件から外し、招待送信・実ユーザー作成・許可リスト変更・本番構築・追加の有料取得は行わない。

管理者/一般ユーザーともトップから/analyzeへ統一。実分析の入力・対象/費用確認・履歴/結果に共通のサイドメニューと状況カードを付けた。従来のDashboardは/admin/mockへ移し、管理者に限定して開発用モックと明記。一般ユーザーにはモック/録画用デモのリンクを表示しない。受付・コメント取得・公開情報確認・分析・結果の工程を表示し、停止時は管理者確認を案内。初回履歴読み込み・履歴なし・通信失敗を分け、通信失敗時は最後の表示を残してGET更新を案内する。開始POSTの受付が不明なら自動再送せず、確認画面と新規見積もり操作を閉じ、履歴確認を案内する。サーバーの予算予約/処理/個人情報の集計範囲は変更していない。

管理者専用/analyze/demoを追加。URL・12人の集計はすべて架空。上部に録画用デモの固定バナー、完了結果にも架空データを明記。実分析と同じ画面で入力済みの架空URL→費用上限の表示例→開始→3.5秒ごとの工程→結果を再現する。一時停止/手動送り/停止表示/リセットが可能。分析の見積もり・開始・履歴APIを呼ばず、ブラウザ内だけに保持し、再読込でリセット。実際の完了済み15人の結果は/analyzeの保存済み履歴から見せる。デモを実データとして紹介しない。録画手順はdocs/DEMO-REVIEW.mdを更新。

ローカルPostgreSQLを含む149テスト、型チェック、Cloudflareビルド、明示configのWrangler dry-run成功。最終バンドルのworkerd/Chromiumで9ケース成功：375px/1440pxの実分析画面の模擬操作と枠不足拒否、既存の所有者/管理者/セッション/Origin制限、デモの全工程・再生/停止/リセット・分析API通信0件、履歴の遅延/失敗/GET復帰、開始応答喪失時のPOST一度だけ。一般ユーザーが/analyze/demo・/admin/mockへアクセスしても/analyzeへ戻されることを確認した。PCの工程表示とモバイルの入力/確認/結果はスクリーンショットでも確認。Nextのroute announcerもalertになるため、エラー検証はmain内のalertを対象にした。これはテストの選択範囲修正で、本番のエラー案内は変更していない。

PR#13 https://github.com/beino-jp/snsanalysis/pull/13 を作成・添付。head6481ab9a9cadad5d2c2a752504e3ee9bb87fb9d7のCI verify2件がSUCCESSとなり、SHA指定でsquash mergeした。main242745e202a6524f12ecd5e2fb71e2b50a667c81と対象headのツリー一致を確認。続きはorigin/mainからcodex/verify-recording-review。PCの工程表示を通常のビューポートのスクリーンショットでも確認した。ローカルfixtureのWrangler起動元と子プロセス、PostgreSQLコンテナを停止済み。実API・実招待・本番構築は行っていない。

公開/loginのNextビルドID更新と、配信CSSの共通ワークスペース/録画デモ用スタイルを確認し、テスト環境への配置を確認した。認証CookieなしのGETで/analyze/demoと/admin/mockが/loginへリダイレクトされることも確認。公開環境では分析POSTや実データの読み取りを行っていない。管理者ログイン後に/analyze/demoを開けば録画用デモを利用できる。実際のユーザー本人による録画とお客さんのOKはこれから。本番環境の作成はOK後とする。

### 2026-11-30 録画専用デモを撤去し、お客さん向けの通常UIへ統一

ユーザーが「録画用デモをやめ、お客さんに実際に出す感じのUIにしたい」と明示。録画する予定を録画専用機能の要件と誤解していたことを認め、方針を修正した。今後は通常の製品UIを本人が録画する。架空データを表示名だけ変えて実結果として見せない。

録画用ナビ・バナー・再生/一時停止/工程送り/停止再現/リセット・タイマーによる工程進行・固定URL/架空集計の生成を製品コードから削除。旧/analyze/demoは/analyzeへリダイレクトする。管理者でも一般ユーザーでも通常メニューは「投稿を分析する」「分析履歴」の二つ。管理者用メニューや開発モックへのリンクは通常画面に置かない。既存の管理者専用URLの認可は維持する。

/analyze/historyを新設し、入力画面から独立して本人の保存済み履歴/集計を閲覧できるようにした。履歴には入力欄/費用確認/開始ボタンを表示しない。「新しい投稿を分析」で/analyzeへ戻る。工程と結果は実APIの保存状態だけを使い、所有者の絞り込み・予算予約・課金処理は変更しない。録画専用に作った架空集計はtests/fixtures/customer-view.tsへ移し、テストでのみ使用する。通常操作と提示手順はdocs/CUSTOMER-REVIEW.mdへ記録、旧DEMO-REVIEW.mdは廃止案内とした。

ローカルPostgreSQLを含む149テスト、型チェック、Cloudflareビルド、明示configのWrangler dry-run成功。ローカルworkerd/Chromiumの10ケースで、375px/1440pxの通常メニュー・履歴遷移・旧URLから通常入力への移動・再読込でPOSTなし、実APIの状態が変わらない限り工程も変わらないこと、停止時に結果を生成しないこと、所有者/管理者制限、通信失敗と受付不明時の案内、枠不足の開始拒否を確認。PCとスマホの履歴画面を画像でも確認した。UI確認にはローカルのテスト応答だけを使い、公開環境の有料APIを呼ばない。先方招待・許可リスト変更・本番構築・追加取得は行っていない。

PR#14 https://github.com/beino-jp/snsanalysis/pull/14 を作成・添付。head615e26050c879775526c59c831d134f4bac4517fのCI verify2件がSUCCESSとなり、SHA指定でsquash mergeした。main0d184ea0e5815f9444e67d780d089d9aaa496096と対象headのツリー一致を確認。続きはorigin/mainからcodex/verify-customer-workspace。ローカルfixtureのWrangler起動元/子プロセスとPostgreSQLを停止済み。先方招待・本番構築・追加の有料分析は行っていない。

公開/loginのNextビルドID更新と、配信CSSから録画専用バナーのスタイルがなくなったことを確認。認証なしのGETで/analyze/historyが/loginへ、旧/analyze/demoが/analyzeへ移動することも確認し、テスト環境への反映を確認した。公開環境で実データの取得/分析POSTは行っていない。今後案内する入口はhttps://test.beino-insight.com/analyze、保存済みの履歴はhttps://test.beino-insight.com/analyze/history。録画専用ページ・架空結果を製品として提示しない。本人が通常UIを録画し、お客さんのOK後に本番環境を作る順序は維持する。

### 2026-11-30 関心の表示を整理し、いいねを含む反応ユーザー分析を追加

ユーザーが関心タグの並びを分かりにくいと指摘し、「本来の仕様はエンゲージメントしているユーザーの分析なので、いいねした人も見に行きたい」と再確認した。コメントだけを製品の完成扱いにしたのは範囲を狭めていたと認めた。本来の対象はいいね＋コメント。実際のいいね取得はまだ実行せず、公開仕様の調査と接続実装を先に進める。

関心をスポーツ・運動、旅行・お出かけ、食・料理、ペット、写真・創作等へ整理し、分野ごとに人数を表示する。同じ人の旅行/京都旅行等は分野では1人として数える。具体的なタグは折りたたみ、関心が分かった人数/分からなかった人数と、普段の関心であり投稿への好意や購入意向ではないことを説明する。既存の保存済み15人・関心5人・費用20円は読み取り時に整理するだけで再取得/AI再実行しない。

公開Actor/BuildのGETで4候補を調べ、件数を1から指定でき、runの既定ストレージへ出力するLanceAPIを選んだ。lance_api/instagram-likers-scraper Build1.0.27、posts/resultsLimit、開始0.0005USD＋投稿処理0.001USD＋結果最大0.0013USD/人の既知3項目に固定。20人の予定額0.0275USD、Actor側の強制課金上限0.05USD。料金・Build・入力/出力・投稿shortcode・重複ID・実績上限を検査し、既定Dataset/KV/Queue/Runを削除する。仕様変更はすべてのActorを開始する前に拒否する。公開仕様は実取得成功の証拠ではない。実アカウント/個人サンプルデータ/実Runへはアクセスしていない。比較と制約はdocs/ENGAGEMENT-ACQUISITION.md。

新しい見積もり/開始はscopeMode=comments_and_likesを保存し、コメント最大20件・いいね最大20人、重複と投稿者本人を除く最大40人を分析する。プロフィールActorの枠は0.12USDへ対応し、取得3本のcap合計0.15USDとは分けて記録する。1回300円/月間600円のアプリ枠は変更せず、新しい予約も作成しない。Workflowは最大40人のステップを処理し、取得3本のI/O用にacquireのtimeoutを15分とする。料金不明では自動再送せず予約を保持する。既存のコメントのみの見積もり/開始/保存済み結果は勝手に拡張しない。requestKeyまたは処理中の同投稿で対象範囲が違えば拒否する。DBのJSON列を使い、新規テーブル/SQL初期化は不要。

取得ID/小文字のユーザー名で重複をまとめ、名前変更は安定IDで統合する。ID矛盾は推測で解決しない。ユーザー名が得られない行は人数を明示してプロフィール分析へ進めない。反応別の氏名・ID・本文・引用はクライアントへ返さず、合計/いいね/コメントの各集計だけを返す。UIでは対象の切り替えと重複人数を表示。0件のいいね取得は「一覧を取得できなかった」とし、実いいね人数ゼロとは扱わない。以前のコメント結果には「コメントのみ・いいね未取得」を明記する。

ローカルPostgreSQLを含む160テスト、型チェック、Cloudflareビルド、明示configのWrangler dry-run成功。追加テストでカテゴリ内の一人一票、名前変更/本人/両方/識別不能/ID矛盾、各Actorの費用/Build/出力仕様/削除、先行Actorも未開始での契約拒否、40人/重複/空取得の全ステップと精算一度だけ、旧scopeと新scopeの競合を検証。最終workerd/ChromiumでPC/スマホ、反応別切り替え、カテゴリ詳細、既存結果の表示、再取得なし、権限、通信失敗等11ケース成功。画面も画像で確認。テストは架空のプロバイダー応答のみで、実いいね取得の完走とは区別する。新しい経路の事前チェック停止は既存の旧コメント専用限定復旧の対象外で、成否不明のまま予約を解除しない。

PR#15 https://github.com/beino-jp/snsanalysis/pull/15 を作成・添付。最終head88b0994c9eb2391e2819c7399a744725dea00122のCI verify2件がSUCCESS、DBを含む全161テスト成功を確認し、SHA指定でsquash merge。main6cab9f0eddc9406d29987e56769081fcc619eff4と対象headのツリー一致も確認した。取得レスポンスの申告totalだけでなく、実際のitems配列長でも上限を強制する追加テストが含まれる。追加分の関連13テスト、型チェック、最終Wrangler dry-runも成功。続きはorigin/mainからcodex/verify-engagement-audience。ローカルWorkerとPostgreSQLは停止済み。実際のいいね取得は未実行で、前回の有料検証1回は完了済みのため、新しい対象/費用を確認してから実取得の動作確認へ進む。

公開/loginのNextビルドID更新と、配信CSSに関心カテゴリ/反応別フィルターのスタイルが含まれることを確認し、テスト環境への反映を確認した。匿名GETの履歴ページは引き続き/loginへ移動する。公開環境の分析POSTや認証済みデータの読み取りは行っていない。既存の15人はコメントのみ・いいね未取得のまま、新しい表示だけを適用する。次の実取得確認は前回の投稿を新規分析として、コメント最大20件＋いいね最大20人、最大40プロフィール、アプリ設定の上限/予約300円で1回という具体的な範囲を提示する。前回の有料検証の承認を新しい取得へ流用しない。実際のいいね取得の成功/全件取得を未確認のまま断言しない。


### 2026-11-30 いいね＋コメントの実取得確認を1回承認、ログイン待ち

前回の投稿をコメント最大20件＋いいね最大20人、重複・投稿者本人を除く最大40人、上限/予約300円で1回確認する具体的な範囲への質問に、ユーザーが「進めて」と回答。今回の追加検証は承認済みで、ログイン後に費用の再確認を挟む必要はない。対象URLはignored .live-test.local.jsonにのみ保持する。月間600円・既存使用額20円は変更しない。招待保留・本番環境はお客さんのOK後という方針も維持する。

操作用Cloud Browserから/analyzeを開いたところ/loginへ移動した。接続できる操作用ブラウザに既存ログイン状態がなく、本人の既存ブラウザとは別のため、ログイン画面をhandoffとして保持し、Cloud Browser上で本人がログインして「ログインした」と知らせるよう依頼した。パスワードは要求/入力しない。まだ見積もり・分析開始・予約追加・有料Actor実行は行っていない。ログイン操作中のページは読まない。再開後は通常UIの見積もりで承認範囲を照合し、一度だけ開始する。停止や受付不明の場合は再送せず、保存状態と外部実行を照合する。


本人が「ログインした」と回答。ambientの本人側ブラウザは/analyzeを示すが、接続可能な操作用Cloud Browserの既存タブは/loginのまま。ブラウザ一覧もChrome cdpの一つだけで、本人のログイン済みタブを操作できる接続はない。ログイン済みとこちらの操作可能状態を混同せず、分析開始・予約追加は未実施。再ログイン要求は取り下げ、現在の本人側画面で対象/費用確認後、承認範囲なら一度だけ開始する手順を案内する。本人の開始後は同じ承認で別の開始を行わず、結果または停止状態を確認する。


### 2026-11-30 案件要件に沿った分析と費用確認なしの操作へ変更

ユーザーは承認済みの追加検証を本人側のUIで「今進めている」と回答。こちらから二度目の開始・追加取得・予約解除は行わない。現時点の完了/いいね取得成功/実費は未確認。今回の分析が旧UIから開始された場合はcampaign契約なしのまま処理する。新しい案件契約を途中挿入しない。

最新の依頼は、費用確認画面をなくし、推定3,000円超なら自動で開始拒否すること、広告案件の要件を文章で入力し、その条件に沿った結果を出すこと。今回のアイススケート案件は添付REQUIREMENTS.mdを確認し、公開用に一般化した要件を入力済みとする。架空の20〜30代等の条件・成功目標・点数を補わない。非公開や材料不足は不適合と扱わず、案件の条件との接点と広告全体の成果を区別する。

通常の実分析は以前からOpenAI gpt-4.1-miniで公開本文の属性/関心を判定する。DATA_PROVIDER/LLM_PROVIDERのmock値は別の旧開発画面用で、この経路のOpenAI接続を無効にしない。追加実装では案件条件（最大4項目）の整理と、各人の根拠付きmatch/not_match/unknownを同じ属性判定呼び出しで保存する。定型のスケート案件は確認済みの条件を使い、任意の要件文だけOpenAIの整理を一度行う。AI応答と料金を先に保存し、曖昧な失敗は再送しない。公開投稿の時刻を最小限保存し、365日等の期間条件は日付不明・期間外なら不明に戻す。画像は保存しない。

結果の先頭に案件条件ごとの根拠あり・明示的に条件と異なる・判断できない人数、条件のいずれかに合うユニーク人数と分母を表示。いいね/コメント切替にも対応。個人名・引用・本文はクライアントへ返さない。案件契約のない過去/進行中の結果は保存済み関心タグだけの限定照合と明記し、日付付きの滑走体験は不明のまま。再取得・AI再実行はしない。

費用は開始ボタンの裏で計算し、サーバー側でも推定3,000円超を拒否する。計算は既知のActor cap、最大40人のAI入力/出力上限、案件整理1回、既存の換算余裕300JPY/USDを含む保守的見積もり。現行20+20人枠では最大227円となり、既存の予約300円内。月間600円・既存使用額・進行中の予約は変更しない。3,000円を使う取得へ勝手に範囲を拡大したり、招待や本番構築を始めたりしない。


ローカルPostgreSQLを含む167テスト成功。案件の既定/自由入力、AI整理の一度だけの実行、引用・投稿日と365日の照合、非公開/材料不足、不明と不適合の区別、所有者別/反応別の集計、保存済み結果の再分析なしを検証。型チェック・Cloudflareビルド・明示configのWrangler dry-run成功。ローカルworkerd/Chromiumの12ケースでPC/スマホ、要件入力済みの一操作開始、3,000円超/検証枠不足の開始拒否、費用UIなし、所有者/Origin制限、開始受付不明時のPOST一度だけを確認。画面画像でPCの要件欄を一列に整えた後、関連3ブラウザケースも成功。すべて偽の外部応答・専用のローカルDB・実分析bindingのないfixtureで実施し、実OpenAI/Apifyや本人の分析に追加呼び出しは行っていない。


PR#16 https://github.com/beino-jp/snsanalysis/pull/16 を作成・添付。最終head fa280aa2435e67b9b289fd9f5ee303ea1deaf84f のCI verify2件がSUCCESSとなり、SHA指定でsquash mergeした。main4c1693cad03c171666c27b358e2623ddd242736cと対象headのツリー一致を確認。続きはorigin/mainからcodex/verify-campaign-assessment。ローカルWorkerとPostgreSQLは停止済み。本人が実行中の追加検証を再送していない。

配置前の公開HTTP読み取りは403/error code1010となり、HTTPクライアントでは検証できなかった。設定や認証を変更しない。以前から選択した操作用Cloud Browserの既存/loginは表示できたが、本人のログイン済みブラウザとは別のため、新しいログインを求めない。配置前のページDOMのスタイルURLは/_next/static/css/5349a2da4fb4718a.css。配置後の公開スタイル更新の確認はこれから。認証済みの実結果や本人の進行中の完了状態を見たとは報告しない。


main4c1693cのGitHubチェック「Workers Builds: beino-insight-test」とverifyの両方がsuccessとなったことを確認。既存の操作用Cloud Browserで公開/loginを更新し、ページDOMのスタイルURLが/_next/static/css/5349a2da4fb4718a.cssから、最終ローカルビルドと同じ/_next/static/css/d501b7a25ca3bff0.cssへ変わったことを確認した。テスト環境への新しいWebビルド反映の証拠であり、本人の認証済みの新規結果を読み取った証拠ではない。新しい案件別AI判定は有料実行未検証、今回は偽応答での167テスト/ブラウザ確認まで。本人が進行中の分析を再実行する必要はなく、完了後の画面更新で保存済み情報の限定照合を確認できる。こちらからの追加有料呼び出し・招待・本番構築は行っていない。


### 2026-11-30 実結果の確認を継続、本人側の表示共有を依頼

ユーザーが、実分析の確認・案件評価の使いやすさ・PCでの提示準備を進めるよう指示し、操作が必要なら知らせるよう依頼。実結果は本人側のログイン済み画面にあり、こちらに接続できるブラウザ/CLIから実DBや本人セッションを読む権限情報はない。前回確認済みの別ブラウザのログイン画面へ再ログインを求めない。追加の有料分析をこちらから始めない。

非同期のテキスト質問で、今回が分析完了/処理中/管理者確認のどれか、完了ならいいね・コメント・両方・全体の人数を依頼した。CUSTOMER-REVIEW.mdへ、重複除外の算式、識別不能の別扱い、いいね未取得と0人の区別、条件別の人数整合、旧結果の照合と新しいAI判定を分ける実結果の確認手順を追記。まだ本人の回答や最新の結果画面を受け取っていないため、実いいね取得・案件別AI判定・お客さん提示可否を完了扱いにしない。本人が結果画面を共有したら読み取り確認から続ける。再実行・予約解除・先方招待・本番構築は行っていない。

## 2026-11-30 取得範囲と人口属性表示の拡張（配置済み）

- 本人の実完了画面は、いいね20＋コメント15−重複1＝34人。最大1,000いいねへ増やす新しい実行はこの作業では開始しない。
- 新規available_likesは最大1,000いいね＋20コメント、重複除外後最大1,020人。取得先の制限で全件・上限到達は保証しない。旧結果の範囲は20+20のまま表示する。
- 月間API管理枠15,000円、1回3,000円以内を本人承認。最大AI入力8,000/output1,600 tokensと各Actor capを含む見積もり2,989円。gpt-4.1-miniのo200k_baseトークン数を外部送信なしで確認し、根拠の1,500文字枠は維持する。プロフィールは最大500人ずつ取得する。
- Supabaseのceiling_yen制約の限定SQLは本人のSuccess画面で確認済み。アプリも更新済み制約を読み取り検証し、未更新なら予約前に拒否する。既存支出・予約はリセットしない。
- 性別・年代・確認できた人数を案件評価より先へ配置。性別×年代は折りたたむ。旧分析の案件別評価未実施を明示し、保存済み関心の限定照合は小さくまとめる。表示の変更で実際の判定可能人数が増えたとは報告しない。
- ローカルPostgreSQLを含む177テスト/48ファイル成功。架空1,020人の完走・500/500/20プロフィール分割・非公開本文の除外・根拠付き人口属性・精算一度を検証。workerdで最大人数のチェックポイントとトークナイザーを検証。Chromium14ケース成功（1440/375px、権限、旧結果、進捗、実ローカルquoteの2,989円/月15,000円・予約なしを含む）。型検査、Cloudflareビルド、明示wrangler.json dry-run成功。
- 実環境の拡張1,000人の取得・人口属性の判定可能率・費用は未検証。招待も本番構築も行わない。

### PR#17の配置確認

PR#17を最終head ee10e96ac6921b57470929367129340038a59b28でCI2件成功後に統合。main 7e583c9f68dadff9de8cbfa5b38aa15aef69b164のtree一致を確認。main CIとWorkers Builds: beino-insight-testが成功（Build 99dc0eaf-7e06-491e-9cf2-cf845f61ea7c、Version 66e2f1f0-c7aa-426b-af0b-bb7a3d91497e）。公開/loginの再読込でCSS /_next/static/css/a2990b44280cdcaa.cssが最終ローカルビルドと一致。公開配置の確認であり、実環境の1,000人取得・認証後の結果画面操作をこちらで行った証拠ではない。

本人側のブラウザで保存済み履歴を再読み込みすれば表示更新を確認できる。SQL再実行・追加ログイン依頼は不要。追加の有料分析、招待、本番環境の構築はしていない。ローカルfixture WorkerとPostgreSQLは確認後に停止した。

## 2026-11-30 拡張後の実行がプロフィール段階で停止

本人が拡張後の分析を開始し、16:26:49 JST作成分がmanual_check_requiredになった。管理者状態画面で、取得段階completed、取得実行3件/ID保存3件、プロフィール実行1件/ID保存1件、判定済み0人、未確定AI応答なし、acquire completed / profiles startedを確認。3,000円は予約枠で実績は未確定。取得したいいねの実人数・プロフィール停止の理由・保存/削除状況はこの画面から判別できない。実記録IDはignored .live-test.local.jsonのみ。

外部APIや実DBを読む資格情報はこの作業環境にない。現在のfailureログはCloudflare ObservabilityのLIVE_FLOW_FAILED、stage profiles、reasonが手がかり。既存記録の再開始・新規登録・予算解除はせず、まず保存済みの停止ログを本人画面で確認する。料金不足、タイムアウト、Actorの出力、保存失敗のいずれかと推測して修正しない。拡張実完走を完了扱いしない。

### プロフィール停止の追加ログと切り分け対応

本人のObservability画面で16:30:42.324 JSTにWorker runtimeのhung/canceled、同時刻のアプリログはstage profiles / reason UNCLASSIFIEDと回答。原因をタイムアウトやメモリと断定する証拠はまだない。既存のプロフィール実行が失敗したのか、データ読み取り・保存で失敗したのかを今の要約画面だけからは判断できない。

コードでは拡張プロフィールを1回最大500件まとめてJSON化していたため、Datasetの読み取りは20件ずつへ変更し、各ページを既存の上限付きテキストとして保存してから次ページを読む。総件数変化・空の途中ページ・重複・対象外のプロフィールは拒否する。Actor開始は従来と同じ1回で、次の有料バッチや失敗した開始を再試行しない。HTTPは30秒で打ち切り、workerdで応答が31秒遅れる架空リクエストの中断とリトライなしを確認する。

今後はActorの終了状態/確認費用/読み取り位置/理由コードを保存する。管理者状態画面では、既存チェックポイントに残る対象人数・保存済みプロフィール数・実行状態・確認済み費用・削除状況を読み取り表示する。古いRUNNINGは保存時の値で現在の稼働を意味せず、未保存値を0件や0円に置き換えない。取得後の今回の記録に再開ボタンを出さず、予約も保持する。旧バージョンで残らなかった理由を後付けで復元したとは主張しない。

### PR#18をテスト環境へ配置

PR#18 https://github.com/beino-jp/snsanalysis/pull/18 の最終head48822d0808d7d3c0ccd95744b5fa4bd64d1047afでCI verify2件成功後に統合。main1253457947764f5166d5075f42c1dbebdf8b8012とツリー一致を確認し、Workers Builds: beino-insight-test成功を確認。ローカルはPostgreSQL込み全体187テスト、その後追加ページング/復旧条件のテストも成功。最終CIは49ファイル成功。workerd/Chromium15ケース成功、最終ビルド後に管理者状態の読み取り専用ケースを再確認し成功。型検査・Cloudflareビルド・明示config dry-run成功。リビルド時に一時的にfixtureのassetsディレクトリがなくなりサーバーが終了したため、再起動して最終ケースを確認した。ローカルのfixture CLI/WorkerdとDBは確認後に停止。

本人の停止記録は再開・精算・予約解除していない。正確な停止原因は未確定のまま。本人側の /admin/live-status を更新し、新しい「保存済みの取得状況」（取得対象数・保存済みプロフィール数・保存時実行状態・確認費用・削除状況）を確認することが次の必要情報。今回の大量読み取り対策を、実停止の解消や拡張実分析の完走と扱わない。追加の有料API呼び出しはしていない。

## 2026-11-30 取得済み1,009人の続行を準備

本人の追加画面で、取得対象1,009人・保存済みプロフィール0人、旧プロフィール実行の保存時READY、費用未確認、外部削除確認済みを確認。旧コードは費用照合を通った後にcostUsdを設定し、finallyで外部削除の確認時に同じ状態を保存するため、今回の停止は完了確認または費用照合までに絞れる。PR#18のページング変更だけで今回が解消したとは主張しない。終端状態・実費は旧ログから復元できていない。本人の料金画面は月間Actor合計であり今回分と断定しない。実記録ID・料金画面の値はignored .live-test.local.jsonに保存。追加の取得は開始していない。

新規available_likesはexecutionVersion=2とし、プロフィール開始自体を20人ずつの別durable stepへ分割する（結果の20件読み込みだけではない）。AIの独立したpaid intentは1人単位のまま、Workflow stepは2人ずつ。最大1,020人で567 steps、実数1,009人で562 steps。旧インフライト契約を自動変換しない。実数のプロフィール保存数を利用者向け進捗へ表示する。

管理者専用の続行は、同じ月・3,000円予約・未精算・保存済みacquire完了/3実行の費用/削除/対象一致・プロフィール1実行のみ/削除済み・保存プロフィール0/AI0・元のacquire completed/profiles startedの2 intentだけを厳格に確認する。前回費用不明を0円にせず、保存済みcap全額を見積もりへ含める。続行時だけAI入力上限5,000tokens（schemaと余裕込み）・出力1,600とし、根拠1,500文字は減らさない。実際の公開テキストを各20人の取得時に事前検査し、超えればAI開始前に停止する。日本語1,500文字の元テキストが同じまま枠内に収まることをworkerdで確認する。

GETでは保存済み内容と残る予約を読み取り確認して続行プレビューを出すだけ。POSTはrequireInternalMutation、URL/費用/保存状態/intentを固定したreview digest、月間台帳→行ロック、旧Workflowのerrored/terminatedを確認し、新しいWorkflowを一度だけ登録する。同じ行・同じ予約枠・同じ反応一覧を使用する。元のprofiles startedは監査のため残し、previousProfileRunsへ記録を保持。開始の成否不明ではdispatch unknownを残し、createを繰り返さない。DB移行・招待・本番環境の作成は不要。

重要：未確定の過去費用が残る場合、AIの全結果を検証して保存した後も、実費actual_yen/cost_usdはNULL、元の3,000円reservedは保持する。原価0円・上限額を実績額として精算しない。raw statusはmanual_check_required、report.source=server-analysis / analysisFinished=true / billingPending=trueを保存し、公開viewだけ分析完了として検証済み集計を返す。顧客UIに費用の確認操作は追加しない。管理者には費用未照合と予約保持を明示する。完了結果があることを理由に台帳を返金/解除しない。過去の実費の最終照合は別途残る。

続行の検証：ローカルPostgreSQL込み全体53ファイル/204テスト成功後、追加した入力超過と3,000円超の拒否ケースも成功。架空1,009人で51回（20×50＋9）のプロフィール開始、反応一覧の再取得0回、AIの根拠付き結果、二重クリック時の新Workflow登録1回、成否不明dispatchの再作成なし、予約/過去支出を維持した結果公開を確認した。workerd/Chromium17ケース成功。実際の整形済みプロンプトで1,500文字の根拠を保持したまま5,000tokens以内に収まるケースと、超過時に課金前に停止するケースを確認。型検査・Cloudflareビルド・明示config dry-run成功。すべて架空サービス応答/ローカルDBで、実際の続行ボタンは押していない。

PR#19を最終head9e3b6498d6907805ee68b435863a6d83e16a05a8でCI2件成功（53ファイル/206テスト）後に統合。main8f46e4ef12f252cb0c02419a7bba7028ae895dcdのtree一致とWorkers Builds成功を確認（Build b3476994-d7e9-4a88-a97e-87cff463ef71、Version 91c00c8c-560e-4645-b5d8-b5c9caf656fe）。実際の続行は未開始。

### 完了後のWorkflow再開に備えた実行方式の固定

精算でDB checkpointが空になるため、実行方式のbooleanを最初のdurable stepで保存する。完了のDB保存後にWorkflowが再開しても同じstep列をたどり、別方式の工程を始めない。最大1,020人で567 steps。旧契約の新しいWorkflowもAIを2人ずつのstepにまとめるが、1人ごとのpaid intentと取得範囲/順序は変更しない。架空のdurable cacheを使い、精算後にDB上の方式が変わっても追加の処理/DB読込なしで同じ結果になることを検証する。

対象の4テスト、型検査、Cloudflareビルドと明示wrangler.jsonのdry-runが成功。追加の実API取得・続行は実行していない。

PR#20 https://github.com/beino-jp/snsanalysis/pull/20 を最終headc5a1ee3aafb032914f7e06f90de93e089376e701でCI2件成功（53ファイル/207テスト）後に統合。mainf277707f1541d84cefba89d066cafcc0bbc53334のtree一致とWorkers Builds成功を確認（Build 981b7b4f-7e5e-4c08-97c9-7c8ea13c1db9、Version 4852b5b6-ef09-45ad-be6b-16d9b61e1d26）。mainの重複CIは配置確認時点では実行中。ローカルのfixture Worker/DBは停止済み。

次の本人操作：ログイン済みの https://test.beino-insight.com/admin/live-status を再読み込みし、「取得済みの対象から分析を続ける」を1回押す。本人の認証済みブラウザはこの作業環境から操作できないため、こちらでは実際の続行を始めていない。新規分析の登録、SQLの再実行、料金画面の追加操作は不要。実際の拡張分析の完走・属性の判定可能率・未確定費用の最終照合は未確認。先方招待・本番環境の作成は引き続き保留。

## 2026-11-30 続行後のプロフィール保存で再停止

本人の管理者画面で、対象1,009人、保存プロフィール38人、AI判定0、profile-batch-0/1 completed、profile-batch-2 startedを確認。最初の2回はverified/削除済み、3回目はSUCCEEDED/saving、Datasetの件数とsummaryは19件、削除状態は未保存。取得自体の失敗とは扱わない。理由はUNCLASSIFIEDのままで、実記録のSQLSTATEや正確な原因は未確定。

コードのUTF-16 sliceが絵文字の途中で切れるとPostgreSQL jsonbが22P02で拒否し、NULも22P05になることをローカルDBで再現。プロフィール/コメント/AI入力の文字列境界を修正し、不正な単独サロゲートとNULは置換文字で保持する。通常の有効な絵文字・日本語は維持し、元の1,500/400文字の上限を増やさない。ページ全体を検証してからチェックポイントへ追加し、保存失敗時には取得結果を外部に残す。今回の原因がこの不備だと断定したものではない。

既存の続行APIを、v2でAI未開始・完了した前のプロフィールページだけが保存され、最後のSUCCEEDED/savingの1ページだけが未保存のケースへ拡張。元Workflowの終了、同じ月/予約、全intent、保存済み人数/対象、全runの実費/cap、古い未確定費用の全capを照合する。38人分は保持。新しいWorkflowでは最初の2ページを再取得せず、最後の成功runをIDからGETして件数/本人名/実費を照合し、保存してから削除する。この復旧工程にはActor.startがなく、取得先が消えていたり状態が違えば停止する。その後だけ未取得のページへ進む。復旧用intentと元のstarted intentを残し、クリック競合や開始応答不明でも再作成しない。

費用は同じ3,000円予約を保持し、元の不明費用を0円にせず、確認済み実費と残りのcapと全員のAI上限で再計算する。人数を減らして枠内へ入れない。今回の実結果の読み直し・追加の有料取得・AI分析はこの作業環境から開始していない。

検証：ローカルPostgreSQL込み55ファイル/228テスト成功。元のUnicode境界でDB拒否を再現し、修正後の保存、既存38人と成功済み19件の読み直しから架空1,009人の結果公開まで確認。読み直しでActor.startを呼ばず、元の予約/過去支出/未知費用cap/取得済み情報を維持。4クリック競合の1起動、応答不明時の再作成なし、対象/費用/件数違いでは外部データを削除しないことも確認。workerd/Chromium18ケース（管理者の読み直しプレビューはGETで変更なし、明示クリックでPOST1回を含む）、型検査、Cloudflareビルドと明示config dry-run成功。本人の実結果が完了した証拠ではない。

PR#21 https://github.com/beino-jp/snsanalysis/pull/21 を最終head3d250cf8063adb7e4e7353d424280d8d79c07110でCI2件成功（55ファイル/228テスト）後に統合。main7b4b9848cda57986844c7187f0f7d75e98a8a3a2とtree一致を確認し、Workers Builds成功を確認（Build 6f7e0825-14ba-4294-9354-24a49cee7d68、Version 0cb561f5-6d32-4f31-b3f0-33e446e74726）。mainの重複CIは配置確認時点で実行中。ローカルfixture WorkerとDBは停止済み。

次の本人操作は /admin/live-status の再読み込み後、一番下の続行パネルの「保存済みプロフィール38人分を保持」の案内を確認し、「取得済みの対象から分析を続ける」を1回押すこと。本人の認証済み画面のみからの操作が必要で、こちらでは実runの読み直し/続きを起動していない。新規分析登録・SQL・料金画面の操作は不要。実際の続行成功・結果・属性の網羅性はまだ未確認。今回の正確な停止原因も未確定で、Unicode保存の不備を見つけたことと区別する。

### PR#21配置後の再停止報告、次の状態確認待ち

本人が再び失敗したと報告。共有は分析履歴の一般的なmanual_check_required表示だけであり、新しい続行が開始されたか、保存済み38人から進んだか、今回の停止工程/理由はまだ未確認。管理者画面の「保存済みの取得状況」以降の共有を依頼し、新規分析/追加の続行をいったん止めるよう案内済み。次はこの状態と元の38人/profile-batch-2 savingを比較する。原因未確認の追加パッチや有料実行を重ねない。現時点で新しいコード変更・取得・予約変更はしていない。

## 2026-11-30 保存495人まで進み、個別プロフィール出力の検証で停止

本人の管理者画面で、対象1,009人・保存495人・AI0、profile-readback-2 completed、profile-batch-0..25 completed、profile-batch-26 startedを確認。前回の保存復旧は成功している。27件目はSUCCEEDED/reading、PROFILE_OUTPUT_INVALID、費用確認済み・外部削除済み。取得先の個別error本文やユーザー名は削除済みで確認不能。具体的なnot_found等の理由を断定しない。

公開ActorメタデータをGETし、Instagram Profile ScraperのDataset仕様にnullable username、inputUrl、error（例not_found）、errorDescriptionがあることを確認。従来はそのような個別取得不可が混じるとページ全体を停止していた。新しい正規化では、対象の名前/URLと照合した正常プロフィールだけを使い、取得不可・未返却・入力と異なる改名結果・曖昧な重複は不明として保持する。名前のないerrorを出力順で人に割り当てない。対応不明の形式や対象外データは停止し、取得済みDatasetは残す。画像・名前から属性を埋めず、未取得者のAIは呼ばない。

旧27回目のDatasetは削除済みなので読み直せない。正常な先行26ページ/495人・元の全intent・前回復旧の完了・Workflow終了・全runの既知費用/削除・元の不明費用cap・同じ月/3,000円予約を照合したうえで、失敗した組だけを一度再確認する管理者操作を追加。元の失敗runはdiscardedProfileRunsへ保存し、実費は最終費用に必ず加算する。新しいretry intentを作り、元startedも監査用に残す。既存495人、いいね・コメント一覧を再取得せず、対象1,009人を減らさず、再確認と残りの最大費用/全員のAI上限が3,000円を超えれば開始しない。開始応答不明では再登録しない。

取得元のtotalと実読み取り件数が異なる既存ページもあるため、保存済み人数は実際のsummaryと対象名で検証する。新しい集計では未取得を受信済みプロフィールに数えず、全対象の分母に含めて不明とする。結果画面に全体の取得人数/未取得人数を表示。元の3,000円予約と費用未確定時の保持は変更しない。

対象38テスト（架空1,009人の全処理、495人の保持、失敗組だけの再確認、元の失敗費用の加算、競合と応答不明を含む）と、workerd/Chromium19ケース（495人を保持する管理者プレビュー、GETで変更なし/クリック時POST1回を含む）が成功。型検査、Cloudflareビルド、明示config dry-run成功。全体テストも進めている。実サービスの取得・続行・AIはこの作業では開始していない。先方招待・本番作成も保留する。

### 再実行のお願いを繰り返さないための検証拡張とPR#22配置

本人から「3、4回同じループなので改善」と指摘。通常データだけのテストでは不十分だったと受け止め、全51バッチ・1,020人に取得不可/nullable username/異なるエラー形式を毎回混ぜる通し検証へ拡張した。識別子のない空行も出力順で人に対応付けず、未返却の対象を不明として保持する。エラー本文はAIに送らない。取得先の一覧自体が配列でない、明示的に対象外の名前/入力URLなど、全体の安全な対応を確認できない出力は停止する。

最終head870d872870f5d6f5bde62624086705daa040eb54でローカルPostgreSQL込み57ファイル/251テストとCI2件が成功。最終ビルドでworkerd/Chromium19ケースを再確認し成功。型検査・Cloudflareビルド・明示config dry-run成功。途中編集と重なったローカル検証の1件は最終版の証拠にせず、ファイルを固定した全体検証を再実行して成功を確認した。

PR#22 https://github.com/beino-jp/snsanalysis/pull/22 を統合し、main62605a392a388f8557b9f26a85655b7a33c3983aとのtree一致とWorkers Builds成功を確認（Build fa40cf14-f2dd-41d3-9721-f4e6a4796197、Version 0b8339c3-7a0d-477c-b39b-8b1a6c8d13dd）。mainの重複CIは配置確認時点では実行中。ローカルfixture WorkerとDBは停止済み。

本人の実際の495人や予約をこの作業から変更していない。実サービスでの続行・有料取得・AIも起動していない。次の必要操作は、ログイン済み /admin/live-status の更新後、一番下の「保存済みプロフィール495人分を保持」の案内から「取得済みの対象から分析を続ける」を1回押すこと。これは認証済み画面をこちらから操作できないために残る起動操作で、仮説確認のために再実行を重ねる案内ではない。実際の完了と属性の判定可能率はまだ未確認で、テスト成功と区別する。新規分析登録/追加SQL/料金画面操作/先方招待/本番作成は不要。

## 2026-11-30 プロフィール取得完了後、AI応答の不完全で停止

本人の最新管理者情報で、対象1,009人、保存済みの有効プロフィール959人、全51取得runはverified/deleted、profile-finish completed、判定済み144人、次の数値intentがstarted、理由AI_INCOMPLETE、保留AI応答ありを確認した。取得段階の停止ではない。いいね・コメント・プロフィールを再取得しない。旧コードは使用量/費用を保存してからAI_INCOMPLETEを投げる一方、終了理由とrefusalを保存していなかったため、実際の途中切れか拒否かは現時点では断定しない。

ユーザーは「不完全応答を単に不明へ飛ばすのでなく、不完全にならないよう修正」と明示。拡張分析のAI出力からusername/status/description/説明reasonの反復を除き、性別・年代・関心・案件条件の判定と短い原文引用だけのstrict schemaへ変更する。本人の根拠テキスト1,500文字は保持し、固定の説明や既知の識別子はサーバーで補う。属性推測/敏感属性の除外、引用照合、日付条件の確認は維持する。

通常の出力枠1,600でlengthまたはJSON/schema不備となった場合、使用量が確定した応答だけを1回、3,200の枠で再処理する。実費・過去の未確定上限・未処理の公開本文の入力/通常出力上限を含めて、同じ3,000円に収まる場合のみ呼ぶ。別intentで開始を記録し、SDK自動retryは無効。通信失敗/使用量不明では再試行せず、拒否/content_filterも再試行しない。再処理後も有効な結果がない人は不明として人数を明示し、他の人の分析を継続する。外部AIが必ず有効な応答を返すと保証するものではない。

今回の停止からの管理者続行は、全取得済みrun/対象名/保存済み人数/前144人の結果/全intent/既知AI費用/元予約/終了済みWorkflowを照合し、元の3,000円予約で未処理のAIからだけ続行する。既存144人の再分析やプロフィール再取得は行わない。旧応答が構造化JSONの書き出しなら、その人から新形式3,200枠で1回処理する。空や拒否の可能性がある旧応答は再試行せず不明として次へ進む。応答本文を有効な判定として流用せず、監査用の固定メタデータのみ保持する。重複クリック/起動応答不明は同じ続行を再作成しない。

この作業環境から実サービスの分析・有料呼び出しは起動しない。先方招待と本番環境の作成は保留。実結果と人口属性の判定可能率は、模擬テストの完走とは区別する。

検証では架空の959有効プロフィール/1,009対象/144判定済みから、途中切れ→拡大再処理成功、拡大後も不完全、content_filter、次の人の正常応答を混ぜて最終結果まで確認。Apify呼び出し0、既存144人の判定保持、7回の模擬AI呼び出しの実費加算、元の3,000円予約/未知費用1.3 USD保持、競合4クリックで起動1回/起動応答不明で再登録なしを確認した。全体60ファイルの検証で280成功、新規HTML表示テスト1件は架空レポートの投稿数不足で失敗したためfixtureを補正し、対象8テスト成功。最終headのCIで全体を再確認する。workerd/Chromium20ケース（AI続行の読取プレビュー/GETによる変更なし/明示クリックでPOST1回、AI応答の不足人数の表示を含む）、型検査、Cloudflareビルド、明示config dry-run成功。

### PR#23 最終確認とテスト環境への配置

PR#23 https://github.com/beino-jp/snsanalysis/pull/23 を最終head74718fd34f698fe72c4b1460acb1739aad714c1eでCI2件成功（60ファイル/281テスト、型検査、ビルド）後に統合した。main32c3c182c80374b4dd9196b4b116631ce66230e2と最終headのtree一致を確認。Workers Builds成功を確認（Build 027adb4c-81cf-42d2-93a1-8308c78926c2、Version 7503f41f-9b2e-492f-b5ba-3f22b1dfdc66）。mainの重複CIは配置確認時点で実行中。ローカルfixture WorkerとPostgreSQLは停止済み。

実サービスの未完了分析はこの作業から起動しておらず、本人の保存済み959プロフィール/144判定/予約も変更していない。次の必要操作は、ログイン済み /admin/live-status を更新し、一番下のパネルに保存済みプロフィール/判定済み人数が保持される説明が出ていることを確認して「取得済みの対象から分析を続ける」を1回押すこと。こちらから本人の認証済み画面は操作できないため、この起動操作が残る。元の3,000円予約内で未処理AIだけを続けるもので、新しい分析登録・SQL・再取得・先方招待・本番環境作成は不要。実データでの続行完了と判定可能率はまだ未確認であり、模擬テストの成功と区別する。

## 2026-11-30 PR#23後の再停止、実停止の原因特定を優先

本人が分析履歴の共通停止表示を再共有し、再発防止を伴う原因調査を指示。一般画面には最新の停止工程/理由/人数がなく、前回と同じ原因とは断定できない。専用の接続先では管理者画面がログインへ移動し、認証済み記録は読めない。現環境にもサービスの秘密/DB接続は付与されていない。本人のログイン済み管理者画面から、最新の停止工程/理由、判定済み人数、AI終了状態の3項目を求めた。追加の実行は依頼せず、回答待ち。実際の最新停止理由が届くまでは、今回の原因解決や実完走を主張しない。

独立したコード調査で、OpenAI SDKのHTTPエラーはstatusを持つが既存分類がstatusCodeだけを読んでいたため400/401/429/500をUNCLASSIFIEDへ落とす不備を再現。実SDK+偽HTTP応答で検証し、固定のHTTP状態/SDK分類/許可したcode・param・request IDだけを保存する。生のbody・メッセージ・headers・本文・APIキーは保存/表示しない。SDKのクラス名は本番の圧縮で変わることもworkerdで再現したため、class.nameでなく同一SDKのinstanceofとHTTP状態で分類する。停止日時とAI続行の登録状況も管理者に表示し、古い作成日時/共通エラーだけから再実行を促さない。

さらに、JSON.parse/Zodで通るNUL/未対応サロゲートがAIの返答や判定ラベルにあるとPostgreSQL jsonb保存で全体停止する経路を再現。生の返答は保存前、復号後の値は判定前に検証する。根拠文字列を黙って修正せず不正な応答として扱い、既知費用・元上限内の1回再処理だけを使う。再処理後も不正ならその人は不明とし後続へ進む。APIの応答なし/費用不明を自動で再呼び出ししない方針は維持する。これらは確認できた不備の修正であり、本人の今回の実停止原因とまだ同定できていない。

この調査での確認：ローカルPostgreSQL込み62ファイル/299テスト成功、workerd/Chromium21ケース、型検査、Cloudflareビルド、明示config dry-run成功。架空の1,009人通し検証へ生のNUL・復号後の不正サロゲート・再処理後も不正・次の人の正常結果を追加し、元の144人/予約/既知費用を保ち、Apify 0回で結果表示まで確認した。SDKをクラスごと置換するだけでなく、実SDKへ偽HTTPを返して送信形式/1回だけの拡大再処理/400,401,429,500の非自動再試行/安全な診断保存を確認した。圧縮済みの実SDK例外の分類もworkerdで確認した。

今回の最新実停止情報は未受領で、追加の続行・新規分析は行っていない。修正は調査用draftとして保持し、実停止理由との照合前に統合/配置/再開を進めない。本人の回答後、この原因との関連をまず確認する。共通の停止画面だけから同じAI_INCOMPLETEや不正文字だと決めつけない。

## 2026-11-30 今回の実停止はCPU時間上限超過と確定

本人の貼り付けた管理者情報を受領。判定済み523人、未確定AI応答なし、数値intent0..522は全completed、次の523は未作成、ai-resume-144 completed、全51プロフィールrun verified/deleted、保存有効959人。failure欄自体がなかった。したがって前回のAI_INCOMPLETEを今回の原因と扱わない。

追加の本人Workflow画面で、318手順、CPU累計約32.56秒、失敗ステップlive-audience-522、表示エラー `Worker exceeded CPU time limit.` を確認した。旧コードはcallback内だけで記録しており、step.do自体のプラットフォーム失敗は外側でLIVE_ANALYSIS_STOPPEDに置き換え、原因を失っていた。

今回の修正：CPU上限を300000msへ明示して省略/縮小をビルド検査で拒否。人物分析中は変更部分だけをDBへ送るようにし、静的なプロフィール/取得journalを再エンコードしない。固定schemaは再利用し、個人本文はキャッシュしない。架空の1,009人の取得記録・本文1,500文字・保存済み523人を使った1,020回分の更新のローカル比較で、保存データを組み立てるCPUを約25.8秒→5.5秒へ削減。上限を実機で保証する数値とは区別する。

同じ保存523人から残り486人だけを1人ずつ処理する範囲指定Workflowを追加した。未完了の有料intentや保留応答が1つでもあれば開始しない。元の3,000円予約・既知費用・旧未確定プロフィール費用1.3 USDの上限・全959プロフィール・523人の判定・元の各intentを保持する。元Workflowのerrored/terminated、同じ月/台帳、review hashと所有者をロック下で照合し、開始応答不明/クリック競合では新しいWorkflowを重ねない。実起動/再取得はこの作業環境から行わない。

範囲開始のindex/countだけを最初の永続stepに保存し、完了済み工程を呼ばず、完了後replayでも元の範囲を使う。新しいプラットフォーム失敗はworkflowFailureとして固定のCPU/サブリクエスト/タイムアウト分類を残し、既存の有料工程の原因は消さない。画像のCloudflare「再起動」は旧コードを使う可能性があるため案内せず、配置確認後にアプリ内の同じ分析の続行だけを案内する。

### PR#24 CPU停止対策の最終確認と配置

PR#24 https://github.com/beino-jp/snsanalysis/pull/24 を最終head1ba8eda67d80ef784ea1cb20c350c4f4979cd07bでCI2件成功（64ファイル/318テスト、型検査、ビルド）後に統合。ローカル全318テスト、最後の監査表示変更の対象21テスト、最終ビルドのworkerd/Chromium22ケース、Cloudflareビルドと明示config dry-runも成功。CPU失敗が二人組stepの前半保存後に発生する状態、523件の完了境界からの486人だけの続行、4クリックで起動1回、起動応答不明では再登録なし、既知費用/旧不明費用cap/3,000円予約を保持するDB通し検証を含む。旧workflowFailureは続行監査へ移し、処理中の停止表示から外す。

統合main ec411f9d5cf41f351ddfcffff2d4b00e03bbc19aと最終headのtree一致を確認。Workers Builds成功を確認（Build 4b8a8bfa-a3e7-4a76-a928-3fb3ecabad02、Version 00e2f368-af96-4fb0-bc17-24399ded42e2）。同じmainの重複CIは配置確認時点では実行中。未認証の管理者GETは307でloginへ移動し、公開画面から管理者情報を読めない。ローカルfixture WorkerとDBは停止済み。

次の本人操作：ログイン済み https://test.beino-insight.com/admin/live-status を更新し、一番下のパネルで保存済みプロフィール959人・判定済み523人・残り486人の案内を確認して「取得済みの対象から分析を続ける」を1回押す。本人の認証済みブラウザをこちらから操作できないため、実サービスでの続行・有料AIは起動していない。Cloudflareの古いWorkflowの再起動は使わない。実データの最終完了と属性の判定可能率は未確認。今回の実停止原因はCPUと確認できたが、外部APIのすべての将来エラーが起こらないと保証するものではない。招待・本番環境作成も引き続き保留。

## 2026-11-30 拡張結果の実完了と、PR評価の読みやすさ改善

本人が完了を報告し、結果のスクリーンショットを共有。表示いいね6,119件、対象いいね1,000人・コメント15人・重複6人で全1,009人。有効プロフィール959人/未取得50人、性別の記述5人、年代17人、関心164人を確認した。性別・年代の網羅性が十分になったという意味ではない。案件条件別の実人数は共有範囲から確認していない。

本人の指示は、PR投稿の評価が読み取れるUIと、投稿全体のいいね数/今回の対象人数の関係を明確にすること。追加のUIUX改善も依頼された。保存済み集計だけを使い、今回のPRで確認できた接点→性別・年代→具体的な関心の順で表示する。冒頭で「投稿のいいね表示数のうち今回調べた人数」を文章で結び、全員/いいね/コメントの切替に応じて案件の人数と分母を変える。取得範囲の詳細は展開式にし、全体への換算や来場・購買の成功スコアは作らない。旧結果の未評価と接点ゼロ/情報不足も区別する。

不明の人数/割合は残してコンパクトに表示し、性別と年代を削除せずに記述のある内訳を先に示す。大きな「その他の関心」は展開式にして具体的な分野を先に表示。完了時の工程図/履歴件数の大きなカードを縮め、元投稿を開くリンクを追加した。再取得・AI再実行・費用枠変更・先方招待・本番環境作成は行わない。

### PR#25 評価UIの最終確認と配置

PR#25 https://github.com/beino-jp/snsanalysis/pull/25 を最終head36509a44b826c76be6a18d65d9585fda52352b16でCI2件成功（64ファイル/320テスト、型検査、ビルド）後に統合。対象19テスト、最終アプリビルドのworkerd/Chromium24ケース、Cloudflareビルド、明示config dry-runが成功。PC/モバイルで全員・いいね・コメント切替に連動した案件の人数/分母、全不明をPR失敗としない表示、旧結果の未評価、取得範囲/AI応答の展開、追加の分析POSTなしを確認。詳細を展開式へ移したため旧E2Eの常時表示アサーションを変更し、全24ケースを再確認した。

main c8d772b7911db74b45a1ad108285fd2f75abfff4と最終headのtree一致、Workers Builds成功を確認（Build 98c8807d-5ccf-468a-9165-6a14a2266010、Version 2be56a3d-9a0f-483b-9388-01b2cf3b3313）。mainの重複CIは配置確認時点で実行中。未認証の履歴GETは307でloginへ移動する。ローカルfixture WorkerとDBは停止済み。

本人は https://test.beino-insight.com/analyze/history を再読み込みするだけで保存済み結果を新UIで確認できる。再分析は不要。こちらは認証済みの実レポート画面を直接読めず、実際の案件一致人数を把握したとは言わない。スクリーンショット検証に用いた19人などの値は架空集計であり、本人の案件結果ではない。取得・AI再実行・費用枠/予約変更・先方招待・本番環境作成は行っていない。

## 2026-12-01 案件に接点がある人と、一般の関心が分かった人の混同を解消

本人画面で、案件条件のいずれかに接点41人/1,009人（アイススケート関心4、カップル・子連れ37、日付付き滑走体験0）、全条件不明784人、一般の趣味・関心164人を確認。41人と164人は異なる集計で、41人が164人にすべて含まれるとは限らない。案件のaudience/experience条件に合っても一般の関心タグがない人がいるため、引き算や割合で交差人数を推定しない。

保存済みの案件判定で実際にmatchがある人を、保存済みaudienceとサーバー内で照合し、その人たちの属性/関心だけをmatchedAudienceとして集計する。個人名・本文・引用はクライアントに出さず、全員/いいね/コメントごとにも同じ集計を用意する。新規取得・AI呼び出し・費用/予約変更はない。

初期表示は案件に接点がある人の特徴とし、「反応した人全体」へ切り替えたときだけ一般の関心人数を表示する。各特徴の対象人数と分母、性別/年代/関心が一緒に切り替わる。全体は参考情報として見出し/説明/色を分け、旧結果・ゼロ接点・新しい集計がない応答は全体の参考表示へ戻る。41人全員がすべての条件に合ったという見出しも避ける。

検証用の架空1,009人は案件41人・一般関心164人・交差24人とし、案件に合うが関心タグなし17人、関心はあるが案件接点なし140人を含める。実レポートの交差人数を24人と確認したものではない。実データの再分析やSQL操作は不要で、配置後の履歴再読み込みで表示を更新する。

### PR#26 対象別の特徴表示を検証して配置

PR#26 https://github.com/beino-jp/snsanalysis/pull/26 を最終head40712d544b80379f8b27eb697ff322bcaeb030c8でCI2件成功（64ファイル/323テスト、型検査、ビルド）後に統合。対象22テスト、workerd/Chromium26ケース、Cloudflareビルドと明示config dry-runも成功。架空データで案件に接点がある41人のうち一般関心24人、全体164人への切替、コメント15人中接点6人への切替、性別/年代も同じ対象へ切替、ゼロ接点/旧結果の全体表示、元データ不変、個別情報の非公開、分析POSTなしを確認。実レポートの交差人数を24人と確認したものではない。

統合main bc26f36522b61f0c3e816537f0fba7114c4564ceと最終headのtree一致、Workers Builds成功を確認（Build 4d47dee7-1860-42bf-b0de-609c9f571ed0、Version 88777682-1ca7-4416-ab91-0a76a57c6e84）。mainの重複CIは配置確認時点では実行中。未認証の履歴GETは307でloginへ移動する。ローカルfixture WorkerとDBは停止済み。

本人は https://test.beino-insight.com/analyze/history を再読み込みするだけで表示を更新できる。初期は案件条件との接点がある人の特徴、全体は参考情報として切替で確認する。実際の41人の趣味・関心の人数は保存済みレポートからサーバーが集計するため、こちらが認証済み実画面で確認したとは言わない。再分析・SQL・新規取得・AI呼び出し・予約変更は不要で、この作業でも実行していない。招待・本番環境作成も引き続き保留。

## 2026-12-01 本人の明記による属性判定と重複人数の説明

本人から性別/年代の不明が多いとの指摘、続けてコメントした人も含めた確認と「全員」といいね＋コメントの母数差の改善を指示。名前の響きから属性を埋めず、従来未使用だった表示名欄の「30代女性」等の明記だけを抽出し、全角数字・生年/誕生日・日付付きの本人年齢を取りこぼさない処理を追加する。分析開始日の日本日付を基準にし、境界/矛盾は不明。子ども/配偶者/顧客の年齢、家族役割、写真、代名詞は性別/年代の根拠にしない。公開記述に裏付けのないAIの属性推測も採用しない。

同じ処理をいいね/コメントへ適用し、表示名の明記だけの公開プロフィールも従来予算の残AI上限に含める。既存の合計1,500文字枠・sourceIndex上限・strict schema・CPU設定・保存差分・予約/費用/再試行方針は維持する。人数計算「いいね＋コメント−重複＝全員」を対象切替の直下に常時表示する。今回の1,000＋15−6＝1,009は投稿表示6,119件とは別の取得対象数。

完了済み結果にはプロフィール全文が残っていないため、表示更新だけで既存の不明人数は減らないことを本人へ説明済み。実取得/AI/続行は未起動。改善後の実データ網羅率や正答率はまだ測定していない。模擬データの判定/通しテスト成功を実精度改善と表現しない。

### PR#27 最終検証とテスト環境への配置

PR#27 https://github.com/beino-jp/snsanalysis/pull/27 を最終head078403cd1615d42854188c2641d402ae2d227ef4でCI2件成功後に統合。最終版のローカルPostgreSQL込み65ファイル/340テスト、属性17ケース、workerd/Chromium26ケース、型検査、Cloudflareビルド、明示config dry-run成功。いいね側/コメント側の属性判定、第三者/ペットの年齢を不明に保つこと、非公開/取得不可の除外、入力1,500文字とsourceIndex上限、PC/375pxの対象人数計算と切替、分析POSTなしを確認。途中の全体実行は編集と重なった1件の失敗を成功扱いせず、コード固定後の全340テストで再検証した。

main732dd647e54cf3a95545a4ed2c72335efd3f640fと最終headのtree一致、Workers Builds成功を確認（Build 74e78654-9ce7-40c8-8ca0-f51b831e799c、Version 9de41a8e-ada9-4913-87be-b484eff5341f）。mainの重複CIは配置確認時点では実行中。未認証の履歴GETは307でloginへ移動。ローカルfixture WorkerとPostgreSQLは停止済み。

人数説明は https://test.beino-insight.com/analyze/history の再読込で確認できる。既存結果の属性人数は変更していない。新しい自己記述判定は次回分析から適用される。実取得・AI・続行・予約変更はこの作業から実行していない。実サービスでの新しい属性網羅率/正答率は未測定。招待と本番環境作成も保留を維持する。

## 2026-12-01 同じURLの新規分析で前回の完了結果へ戻る問題

本人は新ロジックで同じ投稿を再分析しようとしたが、開始ボタン後も前回の完了結果が表示され、新しい日時の履歴がないと回答。7秒の動画では入力済みの投稿URL/案件条件、開始ボタン、前回の完了結果を確認した。こちらの環境には実サービスの認証/DB秘密はなく、本人のDBを直接読んだとは言わない。追加の実取得/AI/続行は行わない。

挙動と一致する原因をDB模擬テストで再現した。liveViewはserver-analysis/analysisFinished=true/billingPending=trueのmanual_check_requiredを完了表示にする一方、reserveLiveはこれを実行中として同じURLの新規requestKeyへ古いIDを返していた。新しい予約/Workflowが作られず、UIは古い結果へスクロールする。上記の厳密な完了条件だけを実行中重複チェックから除き、元の未確定費用/予約/記録を変更せず、月間枠ロック下で新しい予約を認める。古いrequestKeyの再送は古いIDを返す。未完了・不完全な完了フラグ・月間枠不足では新規作成しない。

別のUI不備もブラウザーで修正前に再現：開始IDの受付直後、履歴GETがまだ古い一覧の場合、受付済みの新しい行を消して古い完了結果へ戻る。受付した行を履歴に反映されるまで保持し、確認中の追加開始を止め、受付メッセージを出す。通信は30秒で確認不能の表示へ移し、開始POSTの自動再送はしない。IDのない成功応答も新規結果を捏造せず履歴照合を案内する。実際の分析進捗や結果を時間経過だけで作らない。

### PR#28 最終確認とテスト環境への配置

PR#28 https://github.com/beino-jp/snsanalysis/pull/28 を最終headc98e9d43aaa00a124afbaa6cbd844b638be7dc94でCI2件成功後に統合。PostgreSQL込み65ファイル/346テスト、予約/重複防止13ケース、workerd/Chromium29ケース、最終Cloudflareビルド（型検査含む）と明示config dry-run成功。途中のブラウザー検証は隔離DBとHyperdriveの接続先不一致を直し、最終ビルドで全29ケースを再確認した。実サービスへの有料呼び出しはない。

main d3a0dd3d70a17a8bf304e61b91cedfcbd21aa68aと最終headのtree一致、Workers Builds成功を確認（Build f0d2bc8f-3889-44fc-bc2a-20b2bd0c1012、Version 92b56f17-3564-41be-a775-db2cce8767cc）。mainの重複CIは配置確認時点では実行中。未認証の/analyze GETは307でloginへ移動。ローカルWorkerとPostgreSQLは停止済み。実DBの前回予約/未確定費用は変更せず、分析・取得・AI・続行も起動していない。

本人は https://test.beino-insight.com/analyze を再読み込みし、同じURL/案件条件で開始を1回押す。旧完了結果を返す代わりに、新しい日時の行が選ばれることを確認する。新規実行は本人の認証済み画面から必要で、こちらが実開始/完了を確認したとは言わない。SQLやCloudflare旧Workflowの再起動は不要。本人の動画では、既存の案件接点41人中、一般関心を確認23人/性別1人/年代3人を確認できた（fixtureの交差24人とは別）。

## 2026-12-01 新規分析の登録後に停止、最新の理由を確認中

本人の新しいスクリーンショットで、作成日時12/1 9:53:09の行、受付成功の案内、manual_check_required相当の共通停止表示を確認した。前回の古い完了結果を返す問題とは異なり、新しい記録は登録されている。現在の画面だけでは取得/プロフィール/AI/Workflowなどどこで止まったか判断できず、以前のCPU制限やAI_INCOMPLETEを今回の原因と決めつけない。PCやブラウザーを閉じたせいとも判断しない。

本人へ/admin/live-statusの最新9:53:09記録から、停止した段階/理由コード、保存済みプロフィール数、判定済み人数を求めて回答待ち。画面更新だけで実行は起きない。こちらにはサービスDB/認証がなく、実記録へ直接アクセスできていない。追加取得・AI・新規登録・続行・予約変更は未実行。原因が届く前に推測の修正/配置/再実行を進めない。

## 2026-12-01 Apify無料枠超過後のプロフィール開始拒否と復旧

本人がApifyの無料5 USD枠超過で実行中Actorを停止した通知を共有。その後、Starter月払い19 USDへの課金完了と分析再開を依頼した。本人の最新管理者情報は、新規12/1 9:53:09、取得対象408人、取得済み有効プロフィール19人、判定済み0人、保留AIなし。投稿/コメント/いいねの3実行は取得完了。プロフィールbatch-0は19有効/1取得不可の20枠、費用0.0468 USD、verified/deleted。batch-1の開始がPROVIDER_HTTP_403となり、run IDなし/start_unknown/starting、費用不明、元の3,000円予約保持。再開ボタンはないと本人回答。これは以前の1,009人の停止とは別の記録で、旧復旧の厳密条件には適合しない。

新しい復旧は、元の取得対象/取得journal/20保存枠/全intent/元予約/同月/AI未開始を照合し、403かつrun ID未保存の開始だけを対象にする。管理者が押す読み取り確認で、接続先Apifyの有料状態・月間残枠と、開始〜失敗時刻の前後2分のアカウント内実行一覧を確認する。時間帯は失敗後2分以上・24時間以内に限定。実行一覧が完全な0件と確認できない場合、利用枠不明/不足、以前のWorkflowが終了していない場合は起動しない。公式のuser-run一覧APIと時間フィルターを使用し、元の実行履歴を手動削除した場合は確認の対象外と画面で説明する。根拠：https://docs.apify.com/api/v2/actor-runs-get

再開直前にも読み取り照合を行い、ロック下で保存状態/予算/確認hashを再確認。元の不明な開始記録と最大0.052 USDを保持し、予約を追加せずprofile-batch-1から新しいWorkflowで一度だけ続ける。取得済み投稿/いいね/コメント/最初のプロフィール組は呼ばない。完了済み20枠を含む入力上限を確認し、AI進行は従来の差分保存/300000ms CPU上限を維持する。最大人数でもWorkflow 1024ステップ以内。開始応答不明や競合クリックで別Workflowを追加しない。元の未確定費用は結果完成後も保持し、請求確認と分析完了を区別する。

今回の再開は保存済み408人が対象。課金したからといって、いいねを新たに1,000人まで再取得する処理は行わない。こちらの作業環境から実APIの取得/AI/再開は未実行で、実データの完走や属性の不明率改善を確認したとは言わない。本人には配置後の管理者画面で読み取り確認→確認が取れた場合のみ再開、という操作を案内する。

### PR#29 配置確認と実再開の未完了

PR#29 https://github.com/beino-jp/snsanalysis/pull/29 をhead4e6e184e3dcf0960c38a3278636cee9d5dd29a36でCI2件成功後に統合。PostgreSQL込み68ファイル/371テスト、workerd/Chromium32ケース、Cloudflareビルドと明示config dry-run成功。架空408人のDB通しテストで取得済み20枠を保持し、残りのプロフィールだけ取得してAIへ進むことを確認。実サービスの成功とは区別する。

main4c096a6a4cf8757107baa75391a2c84c30c5c931のtree一致、verifyとWorkers Buildsの成功を確認（Build8942cc6f-2d83-4198-ba2a-a825e4519a9d）。未認証/admin/live-statusは307。本人は再開を明示承認済みなので、再度許可を求めない。現在のチャットにはブラウザ操作ツールが提供されず、実サービスの認証/DB秘密もないため、実際の有料利用枠の照合や再開POSTは未実行。再開済みと報告しない。

本人の認証済み管理者画面を再読み込みし、「Apifyの利用枠と実行履歴を確認」、照合成功後「保存済みデータを使って分析を再開」の順に操作する。新しい分析登録や旧Cloudflare Workflowの再起動は案内しない。接続可能になった場合は同じ記録で実行し、元の408人/保存済み19人/3,000円予約を確認する。

## 2026-12-01 照合ボタンの共通エラーで再開できない報告

本人の画面でPR#29のパネルと保存済み19人の案内が表示されている一方、「Apifyの利用枠と実行履歴を確認」後に共通エラーが出て、再読み込みでも解消しないと確認。パネルの未配置やボタン不存在とは異なる。旧routeは認証/設定/DB/Workflow/ApifyのSDK例外をすべて同じ文面へ変換し、ログも残していなかったため、実際に失敗した箇所はこの画面から特定不能。課金未反映、APIトークンの権限、Workflow照会のどれかを原因と断定しない。

照合の各段階を固定識別子で包み、HTTP状態・既知のDB/設定エラーだけを確認コードとログへ出す。外部エラー本文/URL/トークン/入力/ユーザー名は出さない。読み取り拒否、認証期限切れ、Workflow照会、履歴不確定を区別し、リロードを繰り返す共通案内を廃止する。読み取り失敗で有料開始をせず、元の判定条件/予算/intent/保存データを変更しない。実環境の新しい確認コードをまだ得ておらず、実際の再開障害を解消したとは言わない。

### PR#30 配置と実環境の失敗箇所を確認

PR#30 https://github.com/beino-jp/snsanalysis/pull/30 をhead107ff82901df088fe5b81d06a7c5fe97920e5264でCI2件成功後に統合。PostgreSQL込み69ファイル/378テスト、最終対象30テスト、workerd/ChromiumのPC/375px/読み取り拒否3ケース、Cloudflareビルドと明示config dry-run成功。最初のbuildは新規テストのunknown型で失敗し修正後に成功。最初のブラウザ実行は環境フラグ未指定でskipしたものを成功扱いせず、明示フラグで全3件を実行した。Wranglerのホーム配下ログ作成失敗はXDG_CONFIG_HOMEを/tmpへ指定して解消した。ローカルWorkerとDBは停止済み。

main dfc5fdf986aae0eb180bed6c3ab564e60d819360のtree一致、verify/Workers Builds成功を確認（Build e1e8da29-2e5d-4e7b-8b18-71df714dbdaa）。未認証admin GETは307でログインへ移動。実サービスの読み取り/有料再開は本人の画面から必要。

配置後、本人が照合を押し「ACCOUNT:HTTP_403」を共有した。確定した失敗箇所はApify GET /v2/users/me（private user data）の拒否で、limits/実行履歴の確認前に止まっている。課金の反映待ちやWorkflow照会失敗とは扱わない。403だけでは権限制限の具体設定や別アカウントかは未確定。本人へ https://console.apify.com/settings/integrations のアプリ用トークンの「Limit token permissions」がオンか確認依頼中。値そのものを送らせない。APIトークンのスコープとActor実行時のFull/Restrictedモードは別設定なので混同しない。公式情報：https://docs.apify.com/integrations/api と https://docs.apify.com/api/v2/users-me-get 。本人の設定を確認する前に無条件のFull access化やトークン交換を案内しない。

再開は引き続き未実行。無料枠超過時の元の408人/19有効プロフィール/20保存枠/3,000円予約を維持する。今回の診断で追加のプロフィール取得やAIが始まったとは言わない。

## 2026-12-01 本人が分析の再開を報告、一般向けの費用非表示を確認

本人画面でトークンのLimit token permissionsがオンと確認した後、権限制限OFFはアカウント全体へ権限が広がること、料金上限とは別であることを説明。本人のBilling→Limits画面では月間platform usage上限19 USD、使用0.61 USD、前払い残18.39 USD、上限到達で停止の案内を確認した。上限額を変更せず、アプリ専用トークンだけを対象とする案内の後、本人が「対応した今分析ちゅ」と報告。これは本人の再開報告で、こちらから実DBの進行/完走を確認した証拠ではない。追加の再開・取得・AIをこちらから起動しない。

本人が一般ユーザーに金額等を表示しない仕様か確認を依頼。通常の開始/結果画面には費用カードがないが、開始前APIにestimatedYen/ceilingYen/monthlyApiBudgetYen、履歴APIにactualYen/costUsd/ceilingYen、見積もり拒否時の文言に3,000円、停止理由に費用確認が残っていた。単に満たしているとは答えず、一般向け応答から財務項目と内部停止理由を除き、金額なしの受付可否/管理者問い合わせに揃える。サーバー側の1回3,000円/月15,000円、予約・精算・個別課金cap・再開条件は変更しない。管理者専用/admin/live-statusと保護された再開APIでは従来どおり費用を確認できる。

### PR#31 検証成功、Cloudflareへの配置で停止

PR#31 https://github.com/beino-jp/snsanalysis/pull/31 を最終head ad74234eabc41f94708f61be981c40a3abd3e1cfでCI2件成功後に統合。PostgreSQL込み70ファイル/382テスト、最終の一般向け公開データ/表示21テスト、Cloudflareビルド（型検査含む）、明示config dry-run成功。workerd/Chromiumの対象4ファイル35ケースはPC/375px、通常結果、金額なしの見積拒否/予算停止、一般ユーザーの管理者画面/API拒否、管理者の費用表示、元のDB金額不変を確認した。最初の全42ケース実行では、新規テストのalertがNext.js announcerにも一致した1件を直し、今回の対象外の旧デモ/招待fixtureに必要なChrome/5432 DBがない5件は成功扱いしない。最終対象35件は全成功。ローカルWorker/DBは停止済み。実サービスの有料処理は起動していない。

統合main 0955a8f97453d2ad1c0a9b9e1b8e35ac153e6822と最終headのtree一致。Workers Buildsは失敗（Build ce6f7ed1-dd78-4f9f-885e-5949f7d829be）。GitHubのcheck outputにはログ本文/注釈なしで原因未確定。GitHub Checksのrerequest APIは接続権限checks=write不足で403となり、再試行は起動していない。これは自動承認レビューの拒否ではなく外部API権限の拒否。こちらにはCloudflare認証がないため、本人へ失敗Buildの末尾エラー文を確認依頼中。配置済みと報告しない。一般向けの金額非表示は旧版の例外/APIに残っており、この失敗を解消して新しいBuildの成功を確認することが残件。

## 2026-12-01 配置時の起動CPU制限10021

本人の追加ログ画像で、POST Worker versionsの検証が「Script startup exceeded CPU time limit / code10021」で拒否されたと確認。以前の分析中のCPU停止とは別であり、limits.cpu_ms=300000をさらに上げる対応ではない。公式のWorker起動処理はグローバルスコープ1秒以内：https://developers.cloudflare.com/workers/platform/limits/#worker-startup-time 。

既存entryがLiveAnalysisWorkflowのpipeline、mock分析、retentionを静的importし、o200k_baseの辞書を含む依存を読み込み時に初期化していた。各処理を実行時のdynamic importへ移し、Wranglerのminify=true/keep_names=trueを明示して設定ガードで固定する。Workflowのexport名、ステップ名、予約/paid intent、復旧範囲、入力上限、モデル/トークン計算、300000ms設定は維持する。実際の取得・AI・再開はこの作業から起動しない。

同じ端末のwrangler check startupで、修正前active686.3ms、遅延importだけ522.3ms、遅延import+圧縮281.5msを観測。bundleは21685.79→14918.85KiB。これはローカルの参考計測で、Cloudflare側の起動時間や配置成功の保証ではない。最終Build成功を別途確認する。テストはminifyしたworkerd内で未使用のheavy moduleを初期化しないこと、実行したWorkflow/retentionだけを一度初期化することと既存の処理順を確認する。

### PR#32 配置成功、一般向け費用非表示も反映済み

PR#32 https://github.com/beino-jp/snsanalysis/pull/32 を最終head86d7588c2a40797e25fe87b9f160f03017b74332でCI2件成功後に統合。PostgreSQL込み71ファイル/384テスト、起動/設定/Workflowの対象14テスト、最終Cloudflareビルド（型検査含む）成功。minify=true/keep_names=trueの実fixture Workerで関連4ファイル35ブラウザケースを全件再検証し、一般ユーザーの費用非表示/管理者の費用確認/再開UI/PC・375px/認証の既存動作を確認。最終buildの追加起動計測はactive436.3msで、ローカル測定の揺れがあるため最良値281.5msだけを保証値にしない。

統合main50e5c1876da9abda6d7ab3e7c35322d8f98ab74fと最終headのtree一致、Workers Builds成功を確認（Build9ad8ea78-1d3e-4fbc-b964-636a48c19df3、Version e6242f7c-be45-4f33-ac44-f196fad4a578）。10021で止まっていたPR#31の一般向け費用非表示もこの版に含まれ、テスト環境へ反映された。こちらから実サービスの分析/再開/取得/AI/予約操作は行っていない。本人が再開した分析の実進捗/完走は別途本人の画面で確認が必要で、この配置成功と混同しない。ローカルWorkerとDBは停止済み。金額を確認する場合は保護された管理者画面を使い、ユーザー向け画面/APIに戻さない。

## 2026-12-01 案件適合スコアと明示記述の取りこぼし

本人の最新画面で12/1 9:53:09の同じ分析が完了し、履歴4件/完了4件/処理中0件、いいね397人＋コメント15人−重複4人＝408人を確認した。旧1,009人の分析とは母集団が違う。今回397人になった原因は画面だけでは確定しない。取得設定は最大1,000件であって達成保証ではない。provider返却件数、ユーザー名不明、重複/本人除外を区別し、取得上限と実対象の違いを結果冒頭でも説明する。課金枠の停止が397人の原因だったとは決めつけず、新たないいね取得は行わない。

本人が100点の独自スコアを依頼し、「確認できた情報での案件適合度。不明は採点から外し、情報の充足度を別表示」を選択。保存済みの案件別AI集計から、各条件の接点あり/(接点あり+条件と異なる)を同じ重みで平均する。全員不明の条件は未採点、全条件不明は点数なし。条件数、各点数、既知の母数、条件×人の情報充足度を並べる。充足度50%未満/未採点の条件あり/判定できた人30人未満は参考スコアと明記し、実証済みの統計閾値とは呼ばない。旧saved_findingsは採点せず、来場/購買の成果やPR成功とは扱わない。全員/いいね/コメントの各集計で表示する。保存済み結果のスコア表示に追加取得/AIは不要。一般向けの財務非表示と予算/予約/paid intentは変更しない。

自己記述の補正は従来、短い定型文に一致しないと、モデルが引用しても性別を不明へ戻していた。「30代女性で旅行と料理が趣味です」など本人の明示記述に趣味/居住地が続く形を認識し、根拠原文を保持する。表示名の「30代ワーママ…」は明記された30代だけを保持し、役割から性別を推測しない。氏名の響き/写真/絵文字から属性を補完しない。第三者・事業の対象層・引用・否定の例を検証する。入力1,500文字、source index、個別情報の非公開、私的アカウントの扱いを維持する。

これは架空の明記例の取りこぼし修正であり、実データで不明率/正答率の改善を確認したものではない。完了時には元のprofileInputsを削除しているため、今回の完了済み408人の不明人数がこの配置だけで再計算されるとは案内しない。既存の保存済み判定を使うスコア表示と、今後の明示記述の判定改善を区別する。実サービスの取得/AI/再開はこの作業から起動しない。

### PR#33 配置・検証完了

PR#33 https://github.com/beino-jp/snsanalysis/pull/33 を最終head00df91f1934916c5bdf94763306df2e3593b066bでverify2件成功後に統合。PostgreSQL込み72ファイル/399テスト、最終対象53テスト、Cloudflareビルド/型検査、最終workerd/Chromium関連4ファイル35ケースが成功。初回全体検証中に否定/曖昧文をモデルのage fallbackが保持する回帰例を追加し1件失敗したが、そのガードを含む最終版で全399件を再実行して成功した。PC/375pxで100点でも充足度0.8%なら参考評価、コメント集計の未採点条件、全員不明は点数なし、人数の重複、費用非表示を確認。実ユーザーの属性正答率/不明率改善を確認したとは言わない。

統合main9725407892922b78ddd8fb074ecd432c343fb164のtreeが最終headと一致。main verifyとWorkers Buildsの成功を確認（Build a5563a35-6adb-4f3d-8417-5d37f9aac10d、Version136fe4fb-75e4-469c-aa5d-c916ac0b005b）。Cloudflareは完了時に別check-run IDを作る場合があるため、古い単一check IDのin_progressだけで未反映と判断せず、commit/check-runsの最新一覧で照合する。公開/loginはHTTP200で、リンクされたCSSに新しいlive-fit-summaryが含まれることを確認。未認証の履歴/adminは307。Python urllibは接続経路で403となったがcurlで200と配信物を確認し、サービス自体の拒否とは扱わない。実サービスの認証済み結果/取得/AI/再開/予約操作は未実行。ローカルfixture Worker/DBは停止済み。

## 2026-12-01 シェアURL・要件入力・ロゴと新しい取得停止

本人がInstagram共有URLをパラメータ付きで貼り付けたいと依頼。validateUrl/liveUrl/probePlanは既にquery/hashを除いた同じ投稿URLへ正規化していたため、手動で削除する以前の案内は不要だった。画面にそのまま貼れる説明を追加し、受付確認後は正規化されたURLへ入力表示を更新する。同一投稿のパラメータ違いで二重予約にならないこと、PC/375pxで1回の開始だけを送ることを確認する。外部ホスト/認証情報の制限を緩めず、実サービスの分析を勝手に起動しない。

本人がロゴの文字化けと要件欄の記入例/詳細な条件の照合を依頼。文字はUTF-8破損ではなく、nested brand-lightへmargin-left:-7pxが適用されて重なっていた。分析/ログイン画面のwordmarkを共通化し、重ならない配置へ変更する。要件は固定のアイススケート文を実値として入れず、空欄+薄い詳細記入例+短い記入例と説明にする。5文字の「旅行のPR」から受け付け、短文からは未記入の人口属性や条件を創作しない。詳細文は期間・活動種別・除外・AND/ORを既存最大4観点のrequirement内にも保持し、個人判定でも全条件を照合する指示を明示する。モデルの実精度向上を架空応答の接続試験で証明したとは扱わない。入力/出力token枠、1,500文字の根拠、予算、スコア配点は維持する。

新しい本人の画面は作成12/1 18:52:11、acquire/PROVIDER_HTTP_502でmanual_check_required。取得journal ready、3実行/3run ID保存、保存済み対象10人、プロフィール0実行、判定0人、未確定AIなし、3,000円予約保持。AI/CPUや以前の無料枠403を原因と決めつけない。現行adminは3件それぞれの状態を表示していなかったので、既存の安全なsnapshotを表示し、保存件数も各stepのpost/comment/like集計から出す。raw run ID/本文/キーは表示しない。

今後の502/503/504に対してGET/listのみ最大2回の短い再読取を追加し、SDK全体のmaxRetries=0と有料startの1回限りを維持する。読み取り失敗が続いた場合は既存runとストレージを削除せずretained_for_recoveryで保持する（元のstart timeout/capは有効）。今回の旧コードで既に停止した実行の結果が残っているかは未確認。旧finallyではread失敗時でもabort/deleteへ進む場合があるため、今回の3取得記録のstatus/phase/cleanup/保存件数を照合するまで、再開/新規取得/予約解除は行わない。再開できたと報告しない。

### PR#34 配置完了・今回の取得履歴を確認待ち

PR#34 https://github.com/beino-jp/snsanalysis/pull/34 を最終head75a50925978d4308780148c256154093b43bc503のCI2件成功後に統合。PostgreSQL込み72ファイル/408テスト、関連51テスト（workerd token計測含む）、Cloudflareビルド/型検査成功。PC/375px等の関連35ブラウザケースが成功し、狭い画面で記入例が切れないよう短いplaceholder＋展開式の詳しい例へ整えた最終版で入口4ケースを再検証して成功。補助admin実ブラウザ確認で投稿/コメント/いいねの3カード・保存件数・個別情報なし・POSTなし・checkpoint不変を確認した（初回補助fixtureの月間ledger未作成による外部キーエラーはfixtureを整えて解消）。有料startの502は1回のみ、GET/listの一時502は最大2回再読取、継続502は元run/data保持を検証した。実サービスの有料処理は未実行。

統合main6f814d9c5a98b0d7dcf050b23bcbc9bb1da6d63bと最終headのtree一致。main verify/Workers Builds成功（Build2f7cf5a2-ae2f-412d-9b78-f9d8b1bfeccd、Version941aa59f-91c1-4f31-a4d3-374b203edb12）。公開login HTTP200のHTMLに新wordmark、実際にリンクされたCSSにbrand-wordmark/analysis-brief-exampleを確認。未認証admin307。ローカルWorker/DBは停止済み。

本人へ管理者画面を再読込し、作成18:52:11の「投稿・コメント・いいねの取得履歴」→「いいねの取得」カード全体を求めて回答待ち。今回旧コードのrun/dataが残っているか未確認で、再開成功とは報告しない。ready/3run ID/対象10人/プロフィール・AI未開始/PROVIDER_HTTP_502だけで再取得を許可しない。旧finallyでは取得結果未確認でもdeleteへ進めたため、特にcleanup・costUsd・savedRecordsを確認する。新しい保持処理は既に削除された結果を復元するものではない。3,000円の既存予約とpaid intentを保持し、必要なら元の未知費用も含めた具体的な復旧範囲を確認してから進める。

## 2026-12-01 いいね結果の削除を本人の記録で確認・限定復旧

本人の追加管理者情報で、作成18:52:11は投稿verified/保存1件/cost0/cleanup deleted、コメントverified/保存10件/cost0/deleted、いいねREADY/waiting/保存件数なし/cost未確認/deletedと確認。投稿・コメントのprovider datasetTotalは0でも保存済みsummary/本文があるため、返却total=0を未取得と同一視しない。プロフィール/判定は未開始。READYは保存時の値であり、現在実行中とは扱わない。削除済みのいいねを単なるreadbackで復元できたとは言わない。

新しい限定復旧は、元の月/3,000円予約/取得intent/10人の保存コメント/verified投稿とコメント/固定Buildとcap/未保存で削除済みのいいね/AI・プロフィール未開始を照合する。元Workflowがerrored/terminatedかと、元runがApify GETで不在かを確認し、403等を不在の証拠にしない。元の有料startとrun記録を保持し、同じ分析IDの新しい専用Workflowでいいねだけ最大1,000件を一度再取得する。投稿・コメント・案件の要件は保持し、元acquire intentはstartedのまま残す。新しいacquire-likes-retry intentも先に保存する。既存プロフィール/AIの小さいdurable stepへ進み、入力テキスト1,500文字を削らない。

既存の復旧用入力上限5,000 tokens/出力1,600を使い、元の未確認いいね費用を1.32 USD、新規いいねcap1.32 USD、全プロフィールとAIの残費用を保守的に含める。保存コメント10件なら最大1,010人で計算上2,962円（元の投稿/コメント0・計画AI0の場合）、元3,000円枠内。実データの保存費用に応じたplanで上限超過なら拒否し、予約/利用額をリセットしない。完了時も不明費用1.32 USDを保持し、billingPendingとして結果だけを完了表示する。一般ユーザー向け費用非表示は維持する。別の復旧経路が未知費用を落として使われないようprofile quotaの対象からは除外する。

管理者専用カードに再取得で費用が発生すること、保存済み情報、最大対象、未知費用込み見積もりを出す。ボタン押下時に再照合し、ロック下の状態/hash/月次残高を確認後、一度だけ新Workflowを起動する。競合/応答不明で再dispatchしない。現環境から実API取得/AI/再開/予約操作はまだ行っていない。配置成功後、本人の認証済み管理者画面から操作が必要。

### PR#35 配置・限定復旧経路の検証完了

PR#35 https://github.com/beino-jp/snsanalysis/pull/35 を最終head e48b3b4069ee564c7815b8272f33c9935b4729e4 のverify2件成功後に統合。PostgreSQL込み75ファイル/434テスト、型検査/Cloudflareビルド、既存35ブラウザケースと新しい復旧カード3ケースが成功。新ケースの初回fixtureは元acquire intentを入れ忘れてカードが正しく非表示になったため、fixtureだけ修正して最終3件を再検証した。PC/375pxでボタンと説明の折り返しも確認。

架空のprovider応答で1000いいね＋保存コメント10件−重複5人＝1005人を同じ分析にまとめ、いいね再取得1回＋プロフィール51バッチ、元の投稿/コメント/intent保持、元の未確認費用1.32 USD保持、予約額不変、再実行時の追加呼出しなしを検証。4並行クリックでWorkflow作成は1回、dispatch不明後に再作成しないこと、元runの403は削除証明にしないことも確認した。実サービスの1000件取得/精度/完走を確認したものではない。

統合main 3e2925b51c676f6a6f911ae6362ea9755447b42a と最終headのtreeは7fa5bbcbf800783a2f3b3999ce14404969f4066bで一致。main verifyとWorkers Builds成功（Build 71dc7ab3-8a40-491a-8b99-d8725bddde7f、Version 045f66d3-509c-47e4-9cf9-3b09bb777a50）。公開loginのリンク先CSSにlive-likes-recoveryを確認し、未認証adminは307。ローカルWorker/DBは停止済み。PR添付toolは2回試したが確認応答がなく、添付成功とは扱わない。

本人へ管理者画面の再読込後に「投稿・コメントを保持して、いいねだけ再取得し続ける」を1回押す手順を案内する。元の18:52:11の分析を引き継ぐため作成日時は変わらない。新しい分析の登録や旧Workflowの再起動は案内しない。今回も実サービスの有料取得/AI/再開は当環境から行っておらず、本人の操作後の実進捗/完了は未確認。

## マーケティングレポートと鍵アカウントの公開自己紹介

本人の新しい画面で、同じ18:52:11の分析が完了、表示いいね1,095件、いいね対象1,000人＋コメント10人−重複8人＝1,002人、案件接点63人（関心1/カップル・子連れ62/期間付き体験0）、参考スコア10/100、情報充足度14.3%（431/3,006）と確認。63人の性別は全員不明、年代は1人が40代、普段の関心36人。プロフィール取得/非公開/本文量の実内訳は画像から未確認。PR#35の実再開・完了は本人の結果で確認したが、費用の精算や属性の正答率が確認できたとは扱わない。

本人がマーケティングレポート風UI、計測ロジック再検討、続いて鍵アカウントの公開プロフ/説明文/名前の利用を指示。旧処理はprivateフラグだけで公開biography/表示名の明記まで空にしていた。ここを公開プロフィールだけ使うよう修正し、非公開投稿は保存/AI送信とも除外。表示名は明記された自己紹介部分だけで実名をAIへ送らず、名前の響きや写真/役割から人口属性を推測しない。年齢/性別の認識文型を拡張し、否定/曖昧/引用のモデルage fallbackを廃止。無関係な趣味や子どもへの言及がないことをnot_matchにしない具体例もプロンプトへ追加。実データの正答率/判定可能人数の改善は未測定。

1,500文字/人の本文を先頭数件に偏らせず投稿へ配分し、文章途中の否定切れを避ける。日付/source index/引用は保持する。今後の完了結果には個別情報を含まないtextCoverage集計を残し、鍵アカウントの公開本文あり/なし、公開本文なし、未取得、公開投稿を使えた人/入力枠で省略した人を区別する。旧結果の入力本文は既に削除されており、表示更新だけでは1,002人の不明人数は再判定できない。こちらから追加取得/AI/新規分析は行っていない。

レポートは総括/条件別の人数と積み上げ棒/次の施策/対象者特徴/情報の限界に整理。参考スコアでは「適合度が低い」と総括を断言せず、100点式/不明除外/充足度/全員・いいね・コメント/案件接点者と全員の切替を維持する。印刷・PDF保存はブラウザ標準印刷で、選択中の母数・投稿URL・受付日時を残す。費用は一般向けに出さず、予約/paid intent/CPU300000と遅延import構成を維持。初回ローカル全体テストは、旧private fixtureが公開biographyに「private text」を入れていた4件と、空の鍵アカウントの説明正規化差2件、無効な集計fixture1件で失敗。fixtureの私的本文はlatestPostsへ移し、公開bio判定の独立接続ケースを追加。説明の正規化と集計fixtureを直して全体再検証中。

### PR#36 検証・配置完了

PR#36 https://github.com/beino-jp/snsanalysis/pull/36 を最終head 5eb19d8a13f30b2c7c19ecd0ffe2e4611b37234c のCI2件成功後に統合。最終CIはPostgreSQL込み75ファイル/450テスト全件成功（片方375.53秒）、型検査/本番ビルド成功。ローカルは最終Cloudflareビルド成功、入力/自己記述/workerdトークン上限の41件成功・DB1件スキップ、1,020人/復旧経路5件成功、一般権限を含むPC/375pxの40ブラウザケース成功。最終印刷処理の2ケースも再検証し、全折りたたみを印刷時だけ開いて戻すこと、母数/日時/投稿URL/計算方法/調査範囲を含むA4 PDFの本文と見た目を確認した。PDF/スクリーンショットは架空fixtureであり、実顧客の成果物とは扱わない。

初回fixture修正後の全体検証では74ファイル/445件成功、公開fixtureにも私的本文sentinelを入れた2件が残ったため、その本文を鍵アカウント側だけへ修正して対象5件を再検証した。最後のローカル全体再実行は終了要約なしでexit1になったので、全体成功の根拠は最終headのCI75/450件を採用する。文字枠を全文のない扱いにしないよう、文章単位で省いた後の余白を再配分する回帰例と128種類の長さ/絵文字/原文一致を検証。非拡張scopeも実際のAI入力と同じ1,500文字枠へそろえた。実サービスの取得/AI/再分析は行っていない。

統合main 6199ec46f0d69b893b7a5d0ff8f190272ff90bc0 と最終headのtreeはc8eee4266d0532f76f77f3f46d5b1a83023f6622で一致。Workers Builds成功（Build 47882d0b-01f0-480b-a454-4ad262dcfd7f、Version39bb23dd-5464-4b77-8068-65fd11dfb672）。公開loginにリンクされたCSSでmarketing-report-header/report-evidence-bar/report-print-urlを確認、未認証historyは307。ローカルWorker/所有DBは停止済み。保存済み1,002人は新レポート表示のみで、公開bioを取り直したとは説明しない。新ロジックでの実不明率/正答率は未測定であり、次の有料再分析をこの作業だけで起動しない。

## 2026-12-02 取得情報の棚卸し・日本語と明記の回帰改善

本人の新画面：全体1,002人、プロフィール受信1,001人、公開本文あり469+鍵公開本文152=621人、性別明記0/年代2、関心325、案件接点75人、参考スコア27/100、条件充足12.9%。これを受信の限界/新ロジックの正答率と混同しない。Meta/Apifyの一次資料と現在の処理を照合し、詳細をINSTAGRAM-DATA-RESEARCH.mdに整理。

本人コメントが判定未使用/日時廃棄、400文字より長い最初の文が丸ごと欠落、明記の空白/才/装飾数字/生年月日表記の取りこぼし、モデル不完全応答時にルールで確認できる明記まで落とすことを修正中。1,500文字・最大21source・固定契約/予算/paid intent/CPU設定は維持。新しい所有者限定reportには実入力のみqualityReplayを保持し、既存90日削除。管理者の読み取り比較だけで新ルールの変化を検査できる。一般APIは集計のみ。旧入力は復元できないしモデルの意味判定の無料再実行でもない。

性別を画像/名前/趣味から割り当てる処理は実装しない。年代の顔/趣味からの推定も今回の明記集計へ混ぜず、画像モデルや追加投稿取得を実行したとは案内しない。現在の公式APIは認可されたprofessional accountのInsights等で、任意の反応者の人口属性/全いいね履歴のAPIではない。実サービスの有料取得/AI/再開/予約変更は当環境から行っていない。

### PR#37 検証・テスト配置完了

PR#37 https://github.com/beino-jp/snsanalysis/pull/37 を最終head d7136ba6dc0e32160df7325ccd12f1aaf464cca3 のverify2件成功後に統合。PostgreSQL込み76ファイル/472テスト、型検査/Cloudflareビルド、最終PC/375px等41ブラウザケース成功。ローカル全体は350.35秒。最初の全体検証は、新たなコメント入力で旧mockの「AI呼出しなし/特定1人だけ」の前提が崩れた10件と、不完全AI応答でも本人の明記を回復する期待値1件で失敗。新規分析のmockを本人別に応答させ、旧続行にはevidenceVersion未設定時の入力契約を維持し、明記回復の期待値を修正した最終版で全472件を再実行して成功。再取得・予約保持・unknown charges・一度限りのdispatchを含む27件も個別に成功。

新規acquireでevidenceVersion2を設定し、対象本人のコメント/日時を利用。旧進行中の分析には予定外のコメントAI呼出しを追加しない。判定直前の実入力をqualityInputsへ一人分だけJSONBで追加し、モデル応答ごとに全プロフィール/検証入力を再エンコードしない。全員分の記録が揃った新分析だけqualityReplayとしてreportに限定保持し、既存90日削除を適用。完了時に新しいselectorで入力を再構築したものを「実入力」とは扱わない。一般履歴のSQLでqualityReplay自体を除外し、50結果分の本文をWorkerへロードせず、API/UIは集計だけ。管理者は読み取り比較のみで取得/AI/結果更新を起動しない。旧結果の本文復元や新モデルの無料再判定ではない。

統合main 0d0f4ebb1997bc887d7a27dd1d443dbe9d49a8f1 と最終headのtreeは0d5fd3bc23e706025be2476ab3b8b35c09280beaで一致。Workers Builds成功（Build4c84c8f9-92ea-4c09-aa8c-f6f97cabe826、Version23769fff-569e-441f-9074-2d77fcde89fb）。公開login HTTP200、リンクされたCSS /_next/static/css/0b4123dc3a301554.css のreport-source-coverageを確認、未認証history307。mainの追加CIは配置確認時まだ進行中で、最終head2件と同一treeの検証を採用。PRはタスクへ添付成功。ローカルWorker/所有DB停止済み。

実データの取得・AI・再開・予約操作は行っていない。今回の1,002人の不明人数が配置だけで変わるとは案内しない。実データの不明率/正答率改善は未測定。画像からの年代推定は未実装、名前/画像/趣味から性別を割り当てる処理も実装していない。一次資料の調査と追加取得なしのテキスト活用/判定検証を実装した範囲を明確に伝える。

## 2026-12-02 200人上限での検証を本人が許可

本人が費用を抑えるため200人で検証すると明示。概算は前回の実績から100〜300円程度（150円/USD仮定、上限の約束ではない）と案内済み。名前/画像から性別を割り当てない方針は維持。実際の改善人数はまだ未測定。

sampleSize200をavailable_likesの小規模モードとして追加中。いいね最大180人＋コメント最大20件、重複と投稿者本人除外後の合計最大200人。200いいね＋20コメントにはしない。取得状況と重複で200人未満になることを説明する。固定Build/料金検査を維持し、like cap0.254USD、profile総cap0.52USD、最大トークン込みの保守見積もり610円、内部予約700円。通常の3,000円枠と月15,000円上限や旧予約は変更しない。概算と内部予約の違いは本人に説明済み。一般UI/APIに金額を出さない。

UIは人数選択と200人専用ボタン、URL queryのsample=200と任意のurl/briefの入力準備に対応。リンクを開くだけで開始しない。quoteで200人の応答が確認できなければPOSTしない。requestKey/進行中の同一投稿照合にも人数を含め、旧1000人分析に戻したり別設定での二重開始を許さない。rootの200人/180like制限、workflow count、プロフィール/判定/完了schemaでも上限を確認する。旧大規模用の再開操作は700円の記録を受け付けず、不明な費用をリセットしない。

実サービスの認証済みセッション/APIキーはこの環境にない。過去に本人のin-appブラウザとクラウドブラウザのログインが別だったことが確認済みなので、もう一度クラウドへのログインを求めたり匿名の開始を試したりしない。今回200人で実行する許可は得ているが、配置後に本人のログイン済み画面の開始操作が必要と案内し、入力済みリンクを用意する。実際に開始/完了したと偽らない。
