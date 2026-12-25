# EduEvidence JP

日本の小学校教員向け教育エビデンスポータル。Astro 7 + React 19 + Tailwind 4 + TypeScript。

## ブランド

- **モチーフ**: 成熟した葉(葉脈の通った 1 枚の葉)。姉妹サイト EduWatch JP の「双葉(cotyledon)」と対になり、「積み上げてきたエビデンス」を象徴する
- **アクセント色**: 深緑 `#2b5d3a`(`--color-accent`)
- **ロゴ実装**: `src/components/Logo.astro` が inline SVG + `currentColor` 継承。色を変えたい時は呼び出し側の `color:` / Tailwind の `text-` クラスを変えるだけで済み、SVG を直接編集する必要なし

## 環境

Node.js のバージョンは `.tool-versions` で固定している(`nodejs 26.15.1`。26 LTS に上げた決定は ADR 0046、`engines` と `packageManager` は ADR 0047)。[mise](https://mise.jdx.dev/) を使う前提。

```bash
mise install               # .tool-versions に従って Node 26 を導入
npm ci                     # 依存をロックから復元
npm run prepare            # Git フックを有効化(clone ごとに 1 回。.npmrc の ignore-scripts=true で npm ci は prepare を走らせない)
```

`package.json` の `engines.node` は `>=26.0.0`。CI やエディタ側もこれに合わせる。

**Node の版を上げるときは、Cloudflare 側のビルド変数 `NODE_VERSION` も同じ値に上げる。** Workers Builds は `.tool-versions` を読むが、その版ではビルドしない(2026-11-12 実測: 24.22.2 を指定しても既定の 24.22.1 で走った)。ビルドの版を決めるのは Worker `edu-evidence` の `NODE_VERSION` で、`.node-version` より優先される(2026-11-13 実測: `.node-version` に 26.13.1 を置いても `NODE_VERSION` の 24.22.3 で走った)。ビルド変数は本番(`main`)とプレビュー(それ以外のブランチ)で別々に持つ。変えたら Cloudflare の API `GET /accounts/{account_id}/builds/workers/{Worker のタグ}` を読み、`production_settings.environment_variables` と `previews_base_config.environment_variables` の両方で `NODE_VERSION` が新しい版になったことを確かめる(2026-12-11 時点で Worker `edu-evidence` は `previews_enabled: false`。Worker Previews に切り替えたら、この確かめ方が当てはまるかを実測してから、この段落を直す)。出たばかりの版は、Workers Builds のツールのインストール段階でビルドが落ちる(2026-11 の 24.22.3 は通るまで 1 日以上かかった)。Workers Builds の npm は `package.json` の `packageManager` でしか変わらず、無ければ既定の 10.9.2 になる。新しい Node に同梱の npm の版(nodejs.org の `dist/index.json` の `npm` 欄)に合わせる。このため次の順で上げる。

1. ダッシュボードで `NODE_VERSION` を新しい版にし、上の API で本番とプレビューの両方の値を確かめる
2. `.tool-versions` と、`package.json` の `packageManager` を上げる PR を出し、プレビュービルドのログの `Detected the following tools from environment:` に `nodejs@<新しい版>` と `npm@<同梱の版>` が出て、成功するのを確かめる。`packageManager` を上げ忘れると、Content Checks の `check:package-manager` が赤になる。プレビュービルドが落ちたら(段は問わない)、または版上げをやめたら(PR を出す前でも後でも)、`NODE_VERSION` を元の版に戻し、上の API で両方の値が元の版に戻ったことを確かめる。ビルドが取り消された・走らなかった・出た版が違うときは、その場でビルドをやり直して確かめるか、同じく戻す。インストールの段で落ちたなら、戻したうえで、時間を置いて手順 1 からやり直す
3. CI も通ったら PR をマージする

手順 1 から手順 2 の確認までの間に `main` へ入った変更(Dependabot の自動マージを含む)は、そのビルドも新しい版で走り、入らない版なら落ちる(デプロイのコマンドまで進まないので、配信は前のビルドのまま残る)。この間は手で `main` に入れない。

## ビルド・テスト

```bash
npm run dev                # 開発サーバー(localhost:4322。ファミリー各リポで固定・4321 は未設定プロジェクト用に空けている)
npm run build              # 本番ビルド(OG画像74枚 + Pagefindインデックス生成、約2分)
npm run test:e2e           # Playwright E2Eテスト(ビルド後に実行。件数は `npx playwright test --list` で見る)
npm run vrt                # ビジュアルリグレッションテスト(現 dist を撮影・比較。権威ある比較は CI、後述)
npm run a11y:baseline      # axe-core で a11y 違反一覧を再生成(dev 起動後 `node scripts/a11y-baseline.mjs http://localhost:<port>`)
npm run lint               # oxlint(correctness ルール。warning でも止める。.astro は frontmatter と <script> を見る)
npm run format             # oxfmt で整形(.ts/.js/.json 等。.astro / .md / .yml / .css / .html / wrangler.jsonc / テスト fixture は対象外。ADR 0037)
npm run format:check       # 同上の差分検査(CI はこちら)
npm run check              # Astro型チェック
npm run check:text         # textlint日本語校正
npm run check:consistency  # monthsGained 整合性チェック
npm run check:evidence-strength # エビデンス強度(★)整合性チェック
npm run check:stale        # lastVerified 期限切れチェック(check:all には含まない。CI では走る)
npm run check:reader-literacy # 読者リテラシー(英略語の glossary 未登録・英単語と漢字の混在)
npm run check:sentence-length # 1 文の長さ(200 字超で落ちる。観点 12.4)
npm run check:connectors   # 接続語の反復(観点 12.5。検出では落とさない。CI では走らない)
npm run check:tokens       # デザイントークンの規約
npm run check:package-manager # package.json の packageManager と、.tool-versions の Node に同梱の npm(`npm -v`)の一致
npm run check:links:source # md の外部 URL の到達性(ネットワークに出る。Content Checks では走らない。理由は ADR 0028。週次の link-check.yml〈lychee〉が dist を見る)
npm run check:links:internal # dist の内部リンク切れ(ビルド後に実行。Content Checks では走らない。週次の link-check.yml〈lychee〉が dist を見る)
npm run check:source-sync  # 出典別の照合期限(docs/source-sync-protocol.md。check:all にも CI にも含まない)
npm run check:all          # package.json の連鎖で lint から test:hooks までを一括実行(手元用。format は含まない)。CI の Content Checks とは中身が違う(check:all に入る行のうち、Content Checks で走らないものには各行に注記がある)
npm run test:gate          # 下 3 つの口が通す判定器(assert-test-*.mjs)自身の検証(判定器を通さない・check:all に含む)
npm run test:scripts       # 上の各ゲートが壊れた入力で確実に落ちることの回帰テスト(check:connectors は落ちない代わりに報告の中身を固定。check:all に含む)
npm run test:workflows     # link-check.yml の通知分岐・VRT の配線・ci-summary.yml の通知判定・dependabot-auto-merge.yml の job の if:・cf-purge のビルドの扱い・zizmor の設定の回帰テストと、全部の workflow に当てる曖昧な YAML の判定(下限つき・check:all に含む)
npm run test:hooks         # .claude/hooks/ の回帰テスト(下限つき・check:all に含む)
```

`test:workflows` が見ているのは、`link-check.yml` に埋め込まれた「検出をどう届けるか」の判定。
**壊れても静かに壊れる** — lychee は走り、レポートもアーティファクトに残り、job も緑のまま
**通知だけ**が消える。姉妹リポ okinawa-in-data では、open な link-check Issue があると後続の
検出を捨てており、2026-08-17 に見つかった 404 が 2 日間どこにも出なかった(okinawa-in-data
で塞いだ。塞いだ後の形は同リポの `.github/workflows/link-check.yml`。このリポも同じコードを共有していた)。テストはワークフローから `run:` ブロックを
取り出して bash で走らせ、`gh` をスタブして渡された引数を全部記録する。**ワークフロー本体を取り出して走らせるので、
ワークフロー側を変えるとテスト対象も変わる。** 上限バイト数とレポートのファイル名は
ワークフローから読み取っていて、テストには写していない(写すとここだけ古くなる)。
シェルからは見えない YAML の配線(通知ステップに `continue-on-error` が無いこと・`output:` と
シェルが読むファイル名の一致など)も併せて固定している。
起動条件も固定している — `on:` の値はテストに写している(写しを置かない原則の例外。cron を変えるときはテストの `LINK_CHECK_ON` も直す)。`concurrency:` の値と job の `runs-on` も写して固定し、job のキーは許可リストで絞っている(`if:` / `needs:` / `environment:` などを落とす。どれも写しの例外で、テストの `LINK_CHECK_CONCURRENCY`・`LINK_CHECK_RUNS_ON`・`LINK_CHECK_JOB_KEYS`。#892)。lychee のステップの `if:` も禁じている(lychee のステップを飛ばすと、通知ステップも黙って skip されるとみられる。#890)。

同じ口に `vrt-baseline.test.mjs` が同居している。VRT のベースラインを「main のコード ×
PR のコンテンツ」で撮る配線(ADR 0034)も、**壊れても CI は緑のまま**だから — 運ぶ素材を 1 つ
落としても、テストは走り、多くのページは通る。**一番腐りやすいのは運ぶ素材の allowlist** なので、
`src/` の実ディレクトリを走査して「運ぶ・`paths` で監視する・描画に入らないと明言する」の
三択を強制している。degraded フォールバックの失敗許容が **ビルド 1 つに閉じている**ことも固定している
(`||` の字面だけでなく `set +e` / `if !` の形も禁じている。字面だけだと、
`set +e` で囲む変異が 10/10 緑で通った)。

`vrt-targets.test.mjs` も同じ口にある。VRT の撮影が**静かに減る**経路(対象を消す・ループを絞る・
projects を削る・skip に落とす・`fullPage` を落とす・比較設定を緩める・比較ステップを撮り直しにする・
`use` や撮影コマンドの CLI フラグで断面を潰す・ステップを skip する・起動条件を狭める)は、
VRT 自身では捕まえられない — VRT は `paths` に載る PR でしか起動せず、減った残りは緑のまま通る。
撮影対象は `vrt/targets.mjs` にデータとして持ち、spec とテストが同じ配列を読む。件数は
`playwright test --list` の実出力と突き合わせ、`src/pages/` のテンプレートと 1 対 1 で対応することを
要求する(`/changelog` だけ除外)。**残る穴は spec の書き方そのもの**(`toHaveScreenshot` の第 2 引数での
上書き・実行時 `test.skip(条件)`・import 元の差し替え・`emulateMedia` でのテーマ上書き)で、`vrt/pages.spec.ts` 冒頭に注意書きがある。

`ci-summary-workflow.test.mjs` も同じ口。`ci-summary.yml`(PR の Actions が全部成功したときだけ PR に
@メンション付きコメントを 1 件付け、GitHub Mobile の通知を 1 回にまとめる。方針は ADR 0048 で、edu-law ADR 0036 のミラー)は失敗時に何もしない設計なので、
判定が崩れて通知が消えても workflow は exit 0 のまま。link-check と同じく `run:` を取り出して bash で
走らせ、`gh` はスタブに差し替える。`--jq` のフィルタは**実 jq に通す** — `.app.slug == "github-actions"` の
絞り込みが無いと Cloudflare の check-run(`workflow_run` を起こさない)を待ち続けて通知が消えるので、
フィルタを素通りさせると退行を検出できない。重複防止の印は github-actions[bot] のコメントからだけ拾うことも見る(公開リポなので、誰でも印を先に書ける)。印を探す取得と照合の 3 行は完全一致で固定する(fixture に例を並べるだけでは、fixture に無い項目や組み合わせで絞り込みを緩める・狭める書き換えを塞ぎきれない。#863)。加えて、投稿まで進む経路(PR 番号をイベントから取るか pulls から引くか、bot のコメントが無いか有るか)の 4 つの組み合わせすべてでステップを走らせ、gh のスタブが記録した呼び出しから check-runs の取得・PR 番号の取得・投稿を除くと、コメント一覧の取得 1 回(`--jq` は同じ式)だけが残ることを見る。パスで絞らないので、別のエンドポイントから取る形も、この 2 つの分岐(とその組み合わせ)の中に足した照合も赤になる。4 つの組み合わせが通らない条件(コメントの長さ・環境変数など)の分岐に足した照合と、スタブを通らない呼び出し(`curl`・`command -p gh`・絶対パスの gh など)は、この検査では見えない。そうした形と、ステップの外(workflow や job の env・defaults・concurrency、トリガーの types・branches、needs で飛ばす job)の書き換えも含めて止めるため、zizmor のテストと同じく workflow 全体をパース結果で固定し(マージキーは `!!merge` の形も含めて使わせない)、run は `scripts/__tests__/fixtures/ci-summary/notify-run.sh` の写しと 1 文字ずつ比べる(写しを置かない原則の例外。経路を写す方式では、回していない分岐や死んだコードにする形を塞げなかった。Hayato-Isagawa/edu-law#401)。`workflows:` の列挙だけは写さず、直後に書く列挙の検査に任せる(その検査は名前を trim して比べるので、前後の空白は全体の固定のテストで禁じる)。`ci-summary.yml` を変えるときは、テストの期待値と fixture もコピーで直す。YAML 側は `workflows:` の列挙が「`on:` に `pull_request` を
持つ workflow の `name:`」と過不足なく一致することも見る(PR 起動の workflow を足したのに列挙し忘れると、
その完了では再判定が走らない)。
token の権限と if の式は、字面でなく `yaml` のパース結果で全 job・全 step を見る(`"permissions":` や
`? permissions`・step の if・先頭に置いた別 job など、YAML として等価な書き方が字面の検査を素通りした。#641)。
起動元の conclusion は if に限らず、パース結果の全体で禁じている。
権限と if のパースはマージキー(`<<:`)を展開して読み、notify の if は空白を詰めた式全体を固定する(`|| true` で絞り込みを無効にする形を拾う。#735)。
テストファイルが npm パッケージを直接 `import` するのは、このファイルが初めて。
YAML 側の `workflows:` の列挙と、それと突き合わせる各 workflow のトリガー・`name:` は、パース結果で読む。`on:` が読めない形と、マージキー(`<<:`)を使った workflow は落とす。マージキーを展開すると、GitHub(展開しない)と読みが食い違って黙って緑になりうるため。

`dependabot-auto-merge-workflow.test.mjs` も同じ口。job の `if:`(作成者・head のリポ・actor の 3 条件と、
zizmor の `bot-conditions` を理由つきで抑止するコメント)を行ごと固定する。抑止は条件を書き換えても残るので、
actor だけの判定に戻しても zizmor は何も出さない(1.31.1 で実測)。

`cf-purge-workflow.test.mjs` も同じ口。`cf-purge.yml` は Workers Builds の `build_outcome` を見て purge するかを決める
(ADR 0045。edu-watch の cf-purge とテストの移植)。終端値を知らない・期限で緑に落ちる・確かめられないのに緑で終わる、
のどれでも job は緑のまま purge だけが消えるので、`run:` を取り出して bash で走らせ、`curl`・`sleep`・`date` をスタブに、
jq は実物に通して、終端値ごとの exit と purge の有無、追う先の選び方、API のエラーの分け方、経過時間での期限、
`timeout-minutes` が期限を越えうる最大の時間より長いことを固定している。期限・間隔・回数はステップの `env` から読む。
起動条件も固定している — `on:` の値はテストに写している(写しを置かない原則の例外。テストの `CF_PURGE_ON`)。`concurrency:` の値と job の `runs-on` も写して固定し、job のキーは許可リストで絞っている(`if:` / `needs:` / `environment:` などを落とす。どれも写しの例外で、テストの `CF_PURGE_CONCURRENCY`・`CF_PURGE_RUNS_ON`・`CF_PURGE_JOB_KEYS`。#892)。ステップの `if:` も禁じている(#890)。

`zizmor-workflow.test.mjs` も同じ口。`run:` を走らせず、`yaml` でパースした `zizmor.yml` を見る。zizmor-action に
渡すのが `advanced-security: false`・CI 用の空の設定(`rules: {}`)を指す `config:`・`collect: all` の 3 つだけである
こと、その設定を action の前の step で書くこと、トリガーが `pull_request`・週 1 回の `schedule`・`workflow_dispatch`
であること、マージキーを使っていないこと、そして workflow 全体が決まった形であること(`env` の `ZIZMOR_OFFLINE`・`continue-on-error`・`if`・Checkout の中身も足せない)。どれが崩れても
job は緑のまま検査だけが効かなくなる。`uses:` は Dependabot が上げるので形だけを見る(同じ action の古い SHA への
差し替えは通る)。

workflow のテストが YAML をパース結果で見るときの共通部分は `scripts/__tests__/helpers/workflow-yaml.mjs` に置く
(`*.test.mjs` ではないので node --test の対象外。姉妹リポと同じ中身で、このリポで使わない関数は外している)。
マージキーの判定(`mergeKeyPaths`)・トリガーの読み方(`triggerNames`)と、手元の yaml と GitHub の runner で読みが
食い違いうる書き方を拾う `ambiguousYaml` がある。`ambiguousYaml` が拾うのは、行区切りに使われうる単独の CR・U+0085・
U+2028・U+2029、タブ・LF・CR 以外の制御文字(C0・DEL・C1。行区切りとして読まれる U+0085 を除くと、読みが食い違うのは NUL で、ほかは workflow で使わないので一緒に落とす)、
yaml のエラーと警告(未知のタグ・未知のディレクティブなど)、明示したタグ、`%YAML`・`%TAG` のディレクティブ、マップや列を
キーにした形(`[x]: 1`)、文字列でないキー(null・数値・真偽値。runner はキーを .NET の書式で文字列にしてから重複を
判定するので、`null:` と `"":` のような組が食い違う)、エイリアスをキーにした形(yaml はエイリアスのキーの重複を検出せず、runner はアンカーを拒むか、読み直したうえで重複として拒む)、キーの重複(runner は大文字小文字を区別せずに重複を判定するので、
大文字小文字をそろえて比べる)。どれも yaml が同じ値に読むと、パース結果で比べる全体の固定(ci-summary・zizmor)を素通りする
(#868。`runs-on: !foo ubuntu-latest` が素通りした)。GitHub 側で読みが変わって挙動が変わるかは、
actions/runner と YamlDotNet 5.3.0 のソースを読んで確かめただけで、実行はしていない。判定は `.github/workflows/` の全部の workflow に当て(テストが読む workflow だけに
当てると漏れる)、判定自体が no-op に落ちていないことは書き方ごとの fixture で確かめる。マージキーの判定も、
実ファイルでは条件を 1 つ外しても緑のまま通るので、書き方ごとの fixture で確かめる(`!!merge` のタグの条件だけは、
yaml 2.9.1 では Symbol の条件と重なって単独では固定できない)。3 本とも `zizmor-workflow.test.mjs` の末尾にある。

置き場所を `scripts/__tests__/workflows/` に分けているのは、`test:scripts` の glob
(`scripts/__tests__/*.test.mjs`)がサブディレクトリを拾わないため＝**二重実行しない**。

`test:scripts` / `test:workflows` / `test:hooks` は `assert-test-files.mjs` / `assert-test-results.mjs` を通している。
`node --test` は「glob が 0 件」「中身が空」「全件 skip」のどれでも exit 0 で終わるので、
守っているつもりのガードが no-op に落ちても気づけないため。

**その判定器自身は `test:gate` が検証する**(`scripts/__tests__/gate/assert-test-scripts.test.mjs`。
fixture を一時ディレクトリに作って判定器を spawn し、fail 1 件 / 下限割れ / skip / todo で exit 1、
空ファイルは pass 1 と数える、glob 0 件は assert-test-files が exit 1、を固定する)。
`if (problems.length)` を `if (false)` にする 1 行で 3 口とも恒久 exit 0 になっていた(実測)。
**この口だけは判定器を通さず、`node --test` の親も挟まない** — 判定器を通す口に置くと、判定器が
壊れたとき自己検証の失敗も同じ判定器に握り潰され、`node --test` の親を挟むと、親が `t.skip()` /
`{ todo: true }` 付きの失敗を skip / todo として集計し子の非 0 終了も落として exit 0 にする(実測)。
`node` でファイルを直接実行し(パスが無ければ exit 1)、判定器が塞ぐ「中身が空」は `test:workflows` の口が
行頭 `test(` の静的数で、「全件 skip」(`{ skip: true }` / `t.skip()` / `NODE_OPTIONS=--test-skip-pattern`
は静的数を変えずに 0 本実行にできる)は gate ファイル内の自己計数(末尾まで走った本数 ≠ 定数なら非 0
終了)で塞ぐ。自己計数の登録より前の `process.exit(0)` と、後から登録した exit ハンドラでの
`process.exitCode = 0` は自己計数では止まらないので、`test:workflows` の口が字面で禁じる(禁じているのは
列挙した形だけ)。fixture の spawn では `NODE_TEST_CONTEXT` / `NODE_TEST_WORKER_ID` を
落とす(`node --test` 配下で継承すると内側の `node --test` が「再帰呼び出し」として 0 件実行になる)。
**残る限界**: 判定器の故障と `test:gate` の無力化は、どの組でも 2 ファイルへの明示的な編集で通る /
実運用の引数だけに反応する早期 return(`if (minPass > 20) return 0;`)は小さな fixture では検出できない。

**下限の決め方は口ごとに違う。** `test:workflows` の 196 と `test:scripts` の 82 は実測ちょうど
(余裕ゼロ)なので、**テストを足したら下限も上げること**。`test:hooks` の 82 は実数追随ではなく
「1 ファイルを空にしても割る」境界値(`05f5b9e`。空ファイルも `node --test` は 1 pass と数えるので、総数 − 最小ファイルの本数 + 2)なので、実測 90 と離れていてよい。

**npm script の文字列と下限は、もう一方の口のテストが定数で完全一致固定している**
(`test:scripts` / `test:hooks` / `test:gate` は `scripts/__tests__/workflows/vrt-targets.test.mjs`、
`test:workflows` は `scripts/__tests__/check-scripts.test.mjs`。自分自身を縛ると、ファイルごと
消えたときに縛りも消える)。定数は守る対象から導出せず直接書いてある — ファイルの `test(` を
数えて突き合わせる形だと、中身を空にして下限を巻き戻す 2 手が素通りする。**テストを足したら
npm script と、もう一方の口にある定数の両方を直す**(ずれると相手の口が赤になる)。
`test:hooks` は境界値の式そのものを定数と照合しているので、最小ファイル以外に足したときだけ動く。

**`test(` は行頭にしか書かない。** 定数と突き合わせる静的数は行頭の `test(` しか数えないので、
ブロックや `for` の中・1 行 `for` の後ろ・`t.test(` の subtest・`test.only(`(`--test-only` 無しでも
走る)・`test.it(` / `test.describe(` は実行数だけを増やし、以後その 1 本ぶんの削除が無音になる
(#592 で実測)。相手の口のテストが行頭以外のテスト登録を赤にする(`check-scripts.test.mjs` の
`gate()` 本体 2 行だけ既知)。除外はコメント行(同じ行で閉じる `/* c */ test(` は除かない)と
正規表現**リテラル**直後の `.test(` だけ。**引用符の中も区別しない** — 直前が空白・記号なら赤
(安全側。テスト名・メッセージに字面を書かない)、`\ntest(` のように英数字が直前なら見えない。
**`node:test` の取り込みは `import test from "node:test";` / `const test = require("node:test");` の
2 形だけ** — `it` / `describe` の名前付き import・`import * as`・`import t from`・分割代入の `require` は
同じ検査が赤にする(`it(` は行頭に書いても静的数に載らない)。間接呼び出し(`(test)(`・`(0, test)(`・
`test?.(`・`test.call(` / `.apply(` / `.bind(`)も赤(#596)。残る穴の例: `test ("x")` の空白入り
(`oxfmt --check` が止める)/ 代入の別名(`const t = test; t(`)。変数の正規表現 `RE.test(x)` は偽陽性で赤。

この相互固定で塞げるのは「片方だけを静かに薄める」までで、限界が 2 つある: 相手側の定数まで
書き換える 3 手目を足せば通る / 相互固定している 2 つの口の script に同時に ` || true` を足せば
誰も赤にならない(`package.json` 内 2 行)。塞いでいるのは手数ではなく、どれもガード本体への
明示的な編集として diff に出ること。

`test:scripts` を余裕ゼロにしているのは、`check-consistency.ts` の検査が層ごとに 4 本の
`gate()` に分かれており、1 行消すとその層が丸ごと無防備になるため。`gate()` は 1 本で
2 テストなので、消えれば 82 を割る。

`glossary-inline.test.mjs` の 18 本と `remark-glossary.test.mjs` の 4 本も同じ下限に載っている。
用語ツールチップの変換、set:html に渡す HTML の安全性(FAQ のタグの許可リスト・差し込む値の
エスケープ)、HTML を文字列のまま差し込む API の禁止、用語集の記号は **壊れても CI が全緑のまま**で(型検査は型しか見ず、textlint は
Markdown ソースしか見ず、E2E も a11y 監査も属性値の中身までは届かない)、この 22 本が
唯一の観測点になる。

## プロジェクト構造

- `src/content/strategies/*.md` — 74の指導法(frontmatter + markdown body)
- `src/content/columns/*.md` — コラム31本
- `src/pages/` — Astroページ(ルーティング)
- `src/components/StrategyRow.astro` — 戦略カードコンポーネント
- `src/layouts/Layout.astro` — 共通レイアウト(ヘッダー・フッター・ツールチップJS)
- `src/data/glossary.ts` — 用語集データ(用語集ページ + ツールチップで共用)
- `src/data/faq.ts` / `src/data/policy-evidence.ts` — FAQ と政策対照表の本文。`.astro` から移したのは、VRT のベースラインへ運ばれる `src/data` に載せて本文の編集を中立化するため(ADR 0034)。同型で未移設: `seasonal/july.astro` の `scenes` / `guide/index.astro` の `guides`(データ定数)、`about.astro` / `guide/indicators.astro`(散文がマークアップ直書き)
- `src/plugins/remark-glossary.mjs` — remarkプラグイン(markdown本文の用語自動リンク)
- `src/plugins/trailing-slash-links.mjs` — ビルド後の HTML で内部リンクをスラッシュ付きにそろえる Astro インテグレーション(ADR 0043)
- `src/lib/og-image.ts` — Satori + Sharp による動的OG画像生成
- `src/lib/glossary-inline.ts` — frontmatter テキスト内の用語ツールチップ変換
- `src/content.config.ts` — コンテンツコレクションのZodスキーマ

## コンテンツ編集の鉄則

**効果量(monthsGained)を推測で設定してはならない。** 必ず一次研究(メタ分析・RCT)をWebSearchで確認してから設定する。

出典の優先順位(`monthsGained` の代表値をどの出典から取るか。`docs/CONTENT_GUIDELINES.md` の Rule 1.1a。理由と各段の条件も同所):
1. 日本の研究(★3以上)
2. EEF Teaching and Learning Toolkit
3. Hattie Visible Learning(上限寄りのため参考値扱い)
4. いずれも無ければ `monthsGained: 0` + `monthsUnmeasured: true`

## frontmatter スキーマ

詳細な型定義は `src/content.config.ts` を参照。主要フィールド:

- `title` / `summary` — 必須
- `monthsGained` — 効果量(月数換算、整数)。0 は「測って効果ほぼゼロ」
- `monthsUnmeasured` — 学力効果を月数で示せる研究が無いとき true(表示「測定なし」。`monthsGained: 0` のときだけ可)
- `evidenceStrength` / `cost` — 段階評価
- `subjects` / `grades` / `tags` — 分類
- `category` — カテゴリ(指導法 / 制度・環境 / 知っておくべき知見 / 認知科学 / 家庭・外部)
- `source` / `sourceUrl` / `sourceTitle` — 出典
- `evidence.{eef,japan,hattie}` — 出典別の詳細(併記用、オプション)
- `culturalContext` — 日本の文脈での注記
- `lastVerified` — ページの出典との最終照合日(YYYY-MM-DD)。公開日・更新日としては使わない(ADR 0041)
- `methodology` — 研究詳細(Technical Appendix、オプション)

## ソースバッジの仕組み

`src/components/ui/SourceBadge.astro` が `evidence` オブジェクト内の eef/japan/hattie キーの**有無**でバッジを出し分ける(呼び出し元は `StrategyRow.astro`・`RelatedStrategyCard.astro`・`strategies/[...slug].astro`)。キーが 1 つも無いときは EEF のバッジが出る。`source` フィールドはバッジ表示には使わない。

## 用語ツールチップ

2つの経路で動作:
1. **markdown body** — `remark-glossary.mjs` が初出用語を `<a class="glossary-tip">` に変換
2. **frontmatter テキスト** — `glossary-inline.ts` の `annotateGlossaryText()` が `& < >` をエスケープしてから変換する(`set:html` で使用)。FAQ の回答文だけは HTML 断片なので `annotateGlossaryTerms()` を直接通す。どの描画箇所がどちらを使うかは `glossary-inline.test.mjs` が固定している

ツールチップの表示JS は `Layout.astro` の `<script is:inline>` で共通DOM要素(`.glossary-bubble`)を生成。

## ビジュアルリグレッションテスト(VRT)

共有レイアウト・コンポーネント・`global.css` の改修による視覚回帰を、目視に頼らず差分画像で検出する仕組み(ADR 0024)。機能テスト(`e2e/`)とは別系統で併走する:

- **設定**: `playwright.vrt.config.ts`(`testDir: vrt/`、desktop 1280 / mobile 390 × light / dark の 4 projects(テーマは `colorScheme` のエミュレーションで与える。理由は同ファイルのコメント)、`threshold: 0` + `maxDiffPixels: 0`、`retries: 0`、アニメーション無効)
- **閾値は実測で決めている**。同一ビルド同士の撮り比べは差分 0(閾値 0 で 30 件全通過)。
  一方 `h2` の `letter-spacing` を 0.06em 変える実験では、旧閾値 0.01 だと 30 件中 2 件しか
  落ちなかった(0.001 では 19 件)。**全画面撮影に対して 1% は緩すぎる**。
  その後 ADR 0036 で比率そのものをやめた — 許容量がページの長さに比例して長いページほど甘く、
  Playwright が pixelmatch に渡す `threshold`(既定 0.2)未満の色差は比率を下げても数えられないため(edu-law の実測)
- **リトライは入れない**。差分が実測 0 なら、リトライは間欠的な問題を握り潰すだけになる
- **対象**: `vrt/targets.mjs` の 25 URL(`src/pages/` のテンプレート 26 本と 1 対 1。`/changelog` だけ #433 で対象外、問題が現れたのは #428 で理由は同ファイル冒頭)を `vrt/pages.spec.ts` がフルページ撮影。テンプレートを追加したら代表 URL を 1 行追記する — 忘れると `test:workflows` が赤にする。ダーク断面は #577 で追加(それまで 1 枚も撮っていなかった)
- **ゲート**: `.github/workflows/vrt.yml` が `pull_request` の `paths` で `src/layouts/**`・`src/components/**`・`src/styles/**`・`src/pages/**`(`changelog.astro` は除外)・`src/lib/**`・`src/plugins/**`・`astro.config.*`・`vrt/**`・`playwright.vrt.config.ts`・`package-lock.json`・自身に限定起動(`workflow_dispatch` で手動実行可)。
  `package-lock.json` は依存 bump で走らせるため(ADR 0035)。ただし auto-merge は required しか待たないので、非 major の bump では事後の記録にしかならない
  **`src/content/**` だけの PR では走らないが、「コンテンツ編集では起動しない」ではない** — 効果量の訂正は `guide/indicators.astro` などのテンプレートも同じ PR で触るので起動する(`faq.astro` / `policy-evidence.astro` の本文は `src/data/` に移したので、そちらの訂正では起動しない)。`src/data/**` は ADR 0034 でベースラインへ運ぶ素材にしたため、`paths` からは外してある
- **比較方式(案A + コンテンツ中立)**: CI 内で main と PR を両方ビルドし、同一 Linux 環境で撮影・比較する。ベースライン PNG はコミットしない(`vrt/__screenshots__/` は gitignore)。システムフォント描画の macOS↔Linux 差を回避するため。
  **main 側は「main のコード × PR のコンテンツ」でビルドする**(`src/content` / `src/data` / `src/content.config.ts` を運ぶ)。他ファイルのコンテンツ修正が波及しただけの赤を消すため(ADR 0034)。運ぶ素材の allowlist と degraded 経路は `scripts/__tests__/workflows/vrt-baseline.test.mjs` が固定している
- **逃がし**: コンテンツ側の値の**描画幅**をわざと変えるとき(PR #540 の「測定なし」導入のように、
  `+5ヶ月` → `測定なし` でバッジ幅と折り返しが変わる類)は、中立化すると両側に同じ文字列が入って
  差分が出ない。そのときは Actions から VRT を `workflow_dispatch` で `neutral: false` にして
  手動実行し、素の main ベースラインと撮り比べる
- **ローカル**: `npm run vrt` で現在の `dist` を撮影・比較できる。権威ある 2 ビルド差分は CI 側
- **required check 非対象**: `paths` で限定起動するため main 保護の required には含めない(required にすると起動しなかった PR が塞がる。決定は ADR 0024、いまの required の置き場は ADR 0029)。マージ可否は編集者判断

## ホスティング

Cloudflare Workers の静的アセット配信(Workers Builds が GitHub main を監視して自動デプロイ)。
設定は `wrangler.jsonc`。2026-08-05 に Cloudflare Pages から移行した(ADR 0032)。
ドメイン: edu-evidence.org
セキュリティヘッダー: `public/_headers`(Workers でもそのまま解釈される)
リダイレクト: `public/_redirects`(同上)

**Cloudflare のメールアドレス難読化は Workers では効かない**。Pages 配信時は `mailto:`
が `/cdn-cgi/l/email-protection#…` に置換されていたが、Workers では生のアドレスが出る。
不具合ではなく Scrape Shield の仕様で、受容すると決めている(ADR 0032)。
ボット設定: `public/robots.txt`

## コンテキスト管理

Claude Code とのセッションは context 圧縮 / `/clear` / セッション終了を跨ぐことがある。重要な決定と進行状態は会話ではなくファイルに残す方針:

- **主要な意思決定** → [`docs/decisions/`](docs/decisions/)(ADR、不変)
- **現在のセッションの作業状態** → `.claude/state/active.md`(生きたチェックポイント、git 追跡外)
- **運用方針の全体** → [`docs/context-management.md`](docs/context-management.md)

`.claude/hooks/pre-compact.sh` と `post-compact.sh` が圧縮時に active.md を dump / 再読込リマインダーを出すよう登録されている(`.claude/settings.json`)。
