# Architecture Decision Records (ADR)

本ディレクトリは EduEvidence JP の主要な意思決定の不変記録を集めたものです。なぜその決定に至ったか、どの選択肢が却下されたか、何が起きたら見直すかを時系列で残し、半年後・1 年後の自分や新しい貢献者が意思決定の背景を辿れるようにします。

## 運用方針

- 決定が確定したら新規 ADR を追加(連番 4 桁)
- 番号は書き始める直前に決める。`git fetch origin` の後、`git ls-tree --name-only origin/main docs/decisions/` で `main` の最新の番号を見て、開いている ADR の PR が同じ番号を取っていないかも `gh pr list --state open --json number,files` で確かめる(並行する PR が同じ番号を取ると、後からリネームが要る)。先にほかの ADR が `main` に入ったら、マージ前に番号を取り直す
- **原則として改変しない**(誤植修正、日付を添えた追記や注(例: 0019 の「2026-06-07 追記」、0002 の「注 2026-11-14」)、下の撤回・一部撤回の 2 項による「状態」の書き換えは例外)
- **既存 ADR に残る `memory rule N` / `rule N` は、リポジトリ外の個人メモを指す番号なので第三者は辿れない。** 言い換えは「誤植修正」にあたらないのでそのままにする(多くは同じ行か参照リストに趣旨が併記されている)
- **新規 ADR では番号で参照しない** — 規範の内容を本文に書き切るか、リポジトリ内の文書を指す
- 決定を覆す場合は新規 ADR を起こし、旧 ADR の「状態」を `撤回(#### で上書き)` に変える
- 決定の一部だけを覆す場合も新規 ADR を起こし、旧 ADR の「状態」を `一部撤回(<覆した部分>を #### で上書き)` に変える。「部分と上書きした ADR」の組が複数あるときや、後から別の ADR がさらに一部を覆したときは、同じ括弧の中に「、」でつないで足す(例: `一部撤回(版の決定を 0046、engines の決定を 0047 で上書き)`)。索引の行末には `(一部撤回)` を付ける
- 撤回・一部撤回の 2 項は、0044 以降の ADR が旧 ADR を覆すときに当てはめる。0043 までは、旧 ADR の「状態」を書き換えず、新しい ADR の本文で旧 ADR の記述を訂正していた(0029・0034・0035・0036・0040・0041・0042・0043)。これらが訂正した旧 ADR は状態も索引もそのままなので、訂正があるかは新しい側の ADR で確かめる
- 対象: ブランド体系、技術選定、コンテンツポリシー、レビューフロー、運営方針

## 対象外

以下は ADR ではなく別の場所で管理します。

- コードの実装方針 → コードコメント / PR 本文 / `docs/CONTENT_GUIDELINES.md`
- セッション中の作業状態 → `.claude/state/active.md`
- 日々のコンテンツ編集判断 → 当該ファイルの git history
- 個人の作業嗜好 → メモリ(リポジトリ外)

## テンプレート

```markdown
# NNNN. タイトル

- 状態: 採用 / 撤回(#### で上書き) / 一部撤回(<覆した部分>を #### で上書き)
- 日付: YYYY-MM-DD
- 関連 PR: #N, #M

## 背景

## 検討した選択肢

## 決定

## 帰結

## 撤回 / 再検討の条件
```

詳細な運用方針は [`../context-management.md`](../context-management.md) を参照。

## 索引

- [0001. 植物モチーフによる 4 サイトブランド体系](0001-plant-motif-brand-system.md)
- [0002. Node.js 24 LTS を mise で統一管理](0002-node-24-lts-via-mise.md)(一部撤回)
- [0003. 執筆前 verifier + PR 前 reviewer による 2 段階コンテンツレビュー](0003-two-stage-content-review.md)
- [0004. 公開氏名表記を Isagawa Hayato に統一](0004-public-byline-isagawa-hayato.md)
- [0005. 本体は非営利維持、収益化は別ブランド SaaS に分離](0005-non-commercial-with-saas-separation.md)
- [0006. 反論型コラムを解説型に差し替える(前提検証ルール)](0006-rebuttal-column-replaced-with-explainer.md)
- [0007. UI 状態はセマンティック属性(aria-_ / data-_)で管理する](0007-semantic-attribute-state-management.md)
- [0008. 直線 3px アクセントバーは角張ったリスト要素のみに適用する](0008-linear-accent-bar-scope.md)
- [0009. ファーストビュー(Hero)は縦積み + 大型 H1 を共通スタイルとする](0009-stacked-hero-with-large-h1.md)
- [0010. 本文フォントはシステムフォントスタックに統一し Web フォントを廃止する](0010-system-font-stack-no-webfont.md)
- [0011. ダークモードはシステム追従デフォルト + 手動切替トグル(`data-theme` 属性)で提供する](0011-dark-mode-data-theme-with-system-default.md)(一部撤回)
- [0012. 投稿系ページ(コラム / ダイジェスト)のメタ配置を姉妹サイトで統一する](0012-posts-meta-layout-unified.md)
- [0013. ダークモードのトークン値を可読性重視に再調整する](0013-dark-mode-readability-tuning.md)
- [0014. 本文タイポグラフィを可読性重視にチューニングする](0014-prose-typography-readability-tuning.md)
- [0015. ダーク本文 ink を react.dev の gray-15(`#D0D3DC`)に再微調整する](0015-ink-token-react-dev-gray-15.md)
- [0016. Hattie バッジと amber 系ボックスにダーク variant を追加する](0016-hattie-amber-dark-variant.md)
- [0017. OG 画像生成用フォントをリポジトリに同梱する](0017-og-image-font-bundled.md)
- [0018. 静的 default OG 画像を整備し、個別 OG を持たないページのフォールバックとする](0018-static-default-og-image.md)
- [0019. OG 画像キャッシュ更新ポリシー(姉妹サイト ADR の edu-evidence 適用)](0019-og-cache-refresh-policy.md)
- [0020. 木の部位体系を 5 サイト体系に拡張する](0020-tree-system-expansion-edu-law-edu-research.md)
- [0021. 用語集を src/data/glossary.ts 単一の source of truth に統合する](0021-glossary-single-source-of-truth.md)
- [0022. Dependabot patch/minor 自動マージ運用と main ブランチ保護](0022-dependabot-auto-merge-policy.md)
- [0023. changelog の文体(敬体)と粒度をファミリー統一する(edu-law ADR 0022 ミラー)](0023-unify-changelog-register-and-granularity.md)
- [0024. ビジュアルリグレッションテスト(VRT)を視覚変更 PR に限定して導入](0024-visual-regression-testing.md)
- [0025. content-reviewer の後段に独立反証ゲートを追加(2 段階 → 3 段階レビュー)](0025-adversarial-verification-gate.md)
- [0026. Cloudflare Web Analytics を手動スニペット方式で導入し CSP を最小限緩和する](0026-web-analytics-beacon-and-csp.md)
- [0027. Astro 7 へ移行し、Markdown は `processor: unified()` で従来パイプラインを維持する](0027-astro-7-migration.md)
- [0028. Content Checks を main の required check に昇格する](0028-content-checks-required.md)
- [0029. required check を classic ブランチ保護に一本化し、ruleset の重複を解消する](0029-required-checks-single-source.md)
- [0030. a11y 監査を light/dark 両テーマで行い、label-content-name-mismatch は修正しない](0030-dark-mode-contrast-and-label-in-name.md)(一部撤回)
- [0031. 色トークンを `@theme` に移し、出典系統の色をトークン化する](0031-design-token-layer.md)
- [0032. ホスティングを Cloudflare Pages から Workers static assets へ移す](0032-hosting-on-workers-static-assets.md)(一部撤回)
- [0033. `lastVerified` は「一次ソースとの最終照合日」である](0033-last-verified-is-a-source-check-date.md)
- [0034. VRT のベースラインを「main のコード × PR のコンテンツ」で撮る](0034-content-neutral-vrt-baseline.md)
- [0035. 依存の更新でも VRT を走らせる](0035-vrt-runs-on-dependency-bumps.md)
- [0036. VRT の判定を比率から `threshold: 0` + `maxDiffPixels: 0` に変える](0036-vrt-exact-pixel-threshold.md)
- [0037. lint と整形に oxlint / oxfmt を採用する](0037-oxlint-and-oxfmt.md)
- [0038. 印刷スタイルを global.css の 1 ブロックで提供する(edu-law ADR 0029 ミラー)](0038-print-stylesheet.md)
- [0039. Organization JSON-LD に姉妹サイトの関係を書かない(edu-watch ADR 0071 ミラー)](0039-organization-jsonld-no-sister-relation.md)
- [0040. `lastVerified` の表示ラベルを「出典の最終確認」「主な出典の最終確認」にする](0040-source-check-label.md)
- [0041. 照合日(`lastVerified`)を公開日・更新日として使わない](0041-verification-date-not-publish-or-update-date.md)
- [0042. 照合日の説明を、日付を付けたときの規則に合わせる](0042-verification-date-explanation-matches-past-rules.md)
- [0043. 内部リンクをビルド後の HTML でスラッシュ付きにそろえる](0043-internal-links-trailing-slash.md)
- [0044. トップの悩みカードを stretched link にする(ADR 0030 の決定 2 を上書き)](0044-concern-card-stretched-link.md)
- [0045. cf-purge は本番に出なかったビルドで赤になり、置き換えたビルドを追い、確かめられないときは purge して赤で終わる(edu-watch ADR 0080〜0082 ミラー)](0045-cf-purge-follow-builds-and-fail-visibly.md)
- [0046. Node.js を 26 LTS に上げる(ADR 0002 の版の決定を上書き)](0046-node-26-lts.md)(一部撤回)
- [0047. engines を Node 26 に上げ、Workers Builds の npm を固定する(ADR 0002 と 0046 の engines の決定を上書き)](0047-node-26-engines-and-npm.md)
- [0048. PR の Actions が全部成功したときだけ、PR に 1 回だけ通知する(ci-summary・edu-law ADR 0036 ミラー)](0048-ci-summary-notify-once-on-success.md)
- [0049. 本文のリンクは平常時も下線で示す](0049-underline-body-links.md)
- [0050. テーマの切替で OS と同じ色へ戻したら、OS の設定に従う状態へ戻す](0050-theme-follows-os-again.md)
