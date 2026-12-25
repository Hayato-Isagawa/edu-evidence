# EduEvidence JP

日本の小学校教員向け教育エビデンスポータル。Astro 7 + React 19 + Tailwind 4 + TypeScript。

## ブランド

モチーフ(成熟した葉)・アクセント色(深緑 `#2b5d3a`)・ロゴの実装の規約は [`docs/BRAND.md`](docs/BRAND.md)。ロゴの色は、SVG でなく呼び出し側の `color:` / `text-` クラスで変える。

## 環境

Node.js のバージョンは `.tool-versions` で固定している。[mise](https://mise.jdx.dev/) を使う前提。Node の下限は `package.json` の `engines.node` で、GitHub Actions やエディタの設定もこれに合わせる。

```bash
mise install               # .tool-versions に従って Node を導入
npm ci                     # 依存をロックから復元
npm run prepare            # Git フックを有効化(clone ごとに 1 回。.npmrc の ignore-scripts=true で npm ci は prepare を走らせない)
```

**Node の版を上げるときは、先に [`docs/node-upgrade.md`](docs/node-upgrade.md) を読む。** `.tool-versions` を上げても Cloudflare のビルドの版は変わらない(ビルド変数 `NODE_VERSION` が決める)。`NODE_VERSION` は本番とプレビューで別々の値を持つ。両方を先に上げ、同じ文書の手順で確かめ終えるまでの間(元の版に戻すときも同じ)は、手で `main` に入れない。順序を誤ると本番のビルドが落ちうる。

## ビルド・テスト

```bash
npm run dev                # 開発サーバー(localhost:4322。ファミリー各リポで固定)
npm run build              # 本番ビルド(OG 画像 + Pagefind インデックス生成、約2分)
npm run check:all          # 手元用の一括実行。先に build が要る(check:links:internal が dist を見る)。check:stale・check:source-sync・E2E・VRT は含まない
npm run test:e2e           # Playwright E2Eテスト(ビルド後に実行)
npm run vrt                # ビジュアルリグレッションテスト(現 dist を撮影・比較。権威ある比較は `vrt.yml`、後述)
npm run a11y:baseline -- http://localhost:4322 # axe-core で a11y 違反一覧を再生成(dev 起動後。URL を省くと 4321 を見に行く)
npm run lint               # oxlint(warning でも止める。.astro は frontmatter と <script> を見る)
npm run format             # oxfmt で整形(.astro / .md / .yml / .css / .html / wrangler.jsonc / テスト fixture は対象外。ADR 0037)
npm run format:check       # 同上の差分検査
npm run check              # Astro型チェック
npm run check:text         # textlint日本語校正
npm run check:consistency  # monthsGained 整合性チェック
npm run check:evidence-strength # エビデンス強度(★)整合性チェック
npm run check:reader-literacy # 英略語の glossary 未登録・英単語と漢字の混在
npm run check:sentence-length # 1 文の長さ(200 字超で落ちる)
npm run check:tokens       # デザイントークンの規約
npm run check:package-manager # packageManager と、Node に同梱の npm の一致
npm run check:connectors   # 接続語の反復(検出では落とさない。CI では走らない)
npm run check:links:source # md の外部 URL の到達性(ネットワークに出る。CI では走らない)
npm run check:links:internal # dist の内部リンク切れ(ビルド後に実行。CI では走らない)
npm run check:stale        # lastVerified 期限切れチェック(check:all には含まない。CI では走る)
npm run check:source-sync  # 出典別の照合期限(docs/source-sync-protocol.md。check:all にも CI にも含まない)
npm run test:gate          # test:scripts / test:workflows / test:hooks が通す判定器の自己検証
npm run test:scripts       # 上の検査スクリプトと、用語リンク・内部リンクの変換の回帰テスト
npm run test:workflows     # .github/workflows/ の判定・配線の回帰テスト
npm run test:hooks         # .claude/hooks/ の回帰テスト
```

この文書の「CI」は、PR と main で走る Content Checks(`checks.yml`)のこと。VRT は別の workflow で走る(後述)。リンクは週次の `link-check.yml` が dist を見る(ADR 0028)。

### workflow・検査・テストを変えるとき

- workflow は、壊れても job が緑のまま通知・purge・検査だけが消えるものが多い。変える前に、対応する `scripts/__tests__/workflows/*.test.mjs` の冒頭を読む
- テストは `run:` をワークフローから取り出して走らせる。値や条件をテストに書き写さない(例外は各テストのコメントにある)
- `ci-summary.yml` を変えるときは、テストの期待値と `scripts/__tests__/fixtures/ci-summary/notify-run.sh` もコピーで直す
- テストを足したら、`package.json` の下限と、もう一方の口のテストにある定数の両方を直す
- `test(` は行頭にだけ書く。別名(`const t = test;`)は検査に見えないので使わない
- `scripts/__tests__/helpers/workflow-yaml.mjs` は、姉妹リポと同じ中身にしている(`docs/test-gates.md`)
- 下限・判定器・`test:gate` には、弱めても CI が赤にならない組み合わせがある。変える前に [`docs/test-gates.md`](docs/test-gates.md) を読む

## コンテンツ編集の鉄則

**効果量(monthsGained)を推測で設定してはならない。** 必ず一次研究(メタ分析・RCT)をWebSearchで確認してから設定する。

出典の優先順位(`monthsGained` の代表値をどの出典から取るか。`docs/CONTENT_GUIDELINES.md` の Rule 1.1a。理由と各段の条件も同所):
1. 日本の研究(★3以上)
2. EEF Teaching and Learning Toolkit
3. Hattie Visible Learning(上限寄りのため参考値扱い)
4. いずれも無ければ `monthsGained: 0` + `monthsUnmeasured: true`

## frontmatter

型は `src/content.config.ts`、主なフィールドの意味は [`docs/CONTEXT.md`](docs/CONTEXT.md)。間違えやすいもの:

- `monthsGained: 0` は「測って効果ほぼゼロ」。学力効果を月数で示せる研究が無いときは `monthsUnmeasured: true` を付ける(表示「測定なし」。`monthsGained: 0` のときだけ可)
- `monthsGained` を直したら、その戦略の効果量に触れているサイト内の記述も、同じ PR でそろえる(`docs/CONTENT_GUIDELINES.md` の Rule 1.9)。`check:consistency` が緑でも、そろった証拠にはならない。見ない場所と、読めない書き方があるため(例: `src/pages/guide/indicators.astro`、`src/data/policy-evidence.ts`、ほかの戦略ページの本文、「月」の字が無い `+8`)
- `lastVerified` はページの出典との最終照合日。公開日・更新日としては使わない(ADR 0041)
- 出典バッジは `evidence` の eef / japan / hattie キーの**有無**で出る(`src/components/ui/SourceBadge.astro`)。`source` の値は使わない。キーが 1 つも無いときは EEF のバッジが出る

## 用語ツールチップと本文データ

- 用語集のデータは `src/data/glossary.ts`。markdown 本文は `src/plugins/remark-glossary.mjs`、frontmatter のテキストは `src/lib/glossary-inline.ts` が用語をリンクにする
- `set:html` に渡す frontmatter のテキストは、`& < >` をエスケープする `annotateGlossaryText()` を通す。FAQ の回答文だけは HTML 断片なので `annotateGlossaryTerms()` を直接通す
- FAQ と政策対照表の本文は、`.astro` でなく `src/data/faq.ts` / `src/data/policy-evidence.ts` にある(ADR 0034)

## ビジュアルリグレッションテスト(VRT)

`.github/workflows/vrt.yml` が main と PR を両方ビルドし、同じ環境で撮り比べる(ADR 0024)。ベースラインの PNG はコミットしない。

- **`vrt.yml` の `paths` に当たる PR でしか走らない。** `src/content/`・`src/data/`・`src/content.config.ts`・`public/` だけの変更では起動しないので、VRT に赤が無くても見た目を確かめたことにはならない(ADR 0034)
- required ではないので、赤でもマージは止まらない。非 major の依存の更新では、結果が出る前に自動でマージされる(ADR 0035)
- `src/pages/` にテンプレートを足したら、`vrt/targets.mjs` に代表 URL を 1 行足す
- ベースラインは「main のコード × PR のコンテンツ」で撮る(ADR 0034)。コンテンツ側の値の**描画幅**や、`src/data/` のロジック・`src/content.config.ts` の既定値を変えるときは、起動しても差分が出ないので、Actions から VRT を `workflow_dispatch` で `neutral: false` にして手動実行する
- 閾値を緩めない・リトライを入れない(ADR 0036)
- `vrt/pages.spec.ts` に、`toHaveScreenshot` の引数の上書き・実行時の `test.skip`・`emulateMedia` を足さず、`shotOptions` の import 元(`./targets.mjs`)も差し替えない。比較が効かなくなっても、どの検査も赤にならない(理由は同ファイルの冒頭)

## ホスティング

Cloudflare Workers の静的アセット配信(Workers Builds が GitHub main を監視して自動デプロイ。設定は `wrangler.jsonc`、ADR 0032)。
ドメイン: edu-evidence.org
セキュリティヘッダー: `public/_headers`
リダイレクト: `public/_redirects`
ボット設定: `public/robots.txt`

`mailto:` が生のアドレスで出るのは不具合ではなく、受容すると決めている(ADR 0032)。

## コンテキスト管理

重要な決定と進行状態は、会話ではなくファイルに残す(方針は [`docs/context-management.md`](docs/context-management.md))。

- **主要な意思決定** → [`docs/decisions/`](docs/decisions/)(ADR、不変)
- **現在のセッションの作業状態** → `.claude/state/active.md`(git 追跡外)
