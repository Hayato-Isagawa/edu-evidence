# Node.js の版の上げ方

Node を上げるときにそろえる値は 3 つある: `.tool-versions`、Cloudflare Workers Builds のビルド変数 `NODE_VERSION`、`package.json` の `packageManager`(ADR 0046・0047)。順序を誤ると本番のビルドが落ちうるので、下の手順で上げる。`README.md` の「セットアップ」にも版が書いてあり、古いまま残っても検査は赤にならない。

## Cloudflare 側の版の決まり方

- Workers Builds は `.tool-versions` を読むが、その版ではビルドしない(2026-11-12 実測: 24.22.2 を指定しても既定の 24.22.1 で走った)。ビルドの版を決めるのは Worker `edu-evidence` の `NODE_VERSION` で、`.node-version` より優先される(2026-11-13 実測: `.node-version` に 26.13.1 を置いても `NODE_VERSION` の 24.22.3 で走った)
- ビルド変数は本番(`main`)とプレビュー(それ以外のブランチ)で別々に持つ
- 出たばかりの版は、Workers Builds のツールのインストール段階でビルドが落ちる(2026-11 の 24.22.3 は通るまで 1 日以上かかった)
- Workers Builds の npm は `package.json` の `packageManager` でしか変わらず、無ければ既定の 10.9.2 になる。新しい Node に同梱の npm の版(nodejs.org の `dist/index.json` の `npm` 欄)に合わせる

## `NODE_VERSION` の確かめ方

Cloudflare の API `GET /accounts/{account_id}/builds/workers/{Worker のタグ}` を読み、`production_settings.environment_variables` と `previews_base_config.environment_variables` の両方で `NODE_VERSION` が意図した版になったことを確かめる。

2026-12-11 時点で Worker `edu-evidence` は `previews_enabled: false`。Worker Previews に切り替えたら、この確かめ方が当てはまるかを実測してから、この節を直す。

## 手順

1. ダッシュボードで `NODE_VERSION` を新しい版にし、上の API で本番とプレビューの両方の値を確かめる
2. `.tool-versions` と、`package.json` の `packageManager` を上げ、`README.md` の版も直す PR を出し(メジャーを上げるときは、同じ節の `mise install` の上のコメントにある番号も直す)、プレビュービルドのログの `Detected the following tools from environment:` に `nodejs@<新しい版>` と `npm@<同梱の版>` が出て、成功するのを確かめる。`packageManager` を上げ忘れると、Content Checks の `check:package-manager` が赤になる。落ちたら・版上げをやめるなら、下の「落ちたとき・やめるとき」に進む
3. CI も通ったら PR をマージする

手順 1 から、手順 2 の成功を確かめるか、下の「落ちたとき・やめるとき」で元の版に戻したことを確かめるまでの間に `main` へ入った変更(Dependabot の自動マージを含む)は、そのビルドも新しい版で走り、入らない版なら落ちる(デプロイのコマンドまで進まないので、配信は前のビルドのまま残る)。**この間は手で `main` に入れない。**

## 落ちたとき・やめるとき

- プレビュービルドが落ちたら(段は問わない)、または版上げをやめたら(PR を出す前でも後でも)、`NODE_VERSION` を元の版に戻し、上の API で両方の値が元の版に戻ったことを確かめる
- ビルドが取り消された・走らなかった・出た版が違うときは、その場でビルドをやり直して確かめるか、同じく戻す
- インストールの段で落ちたなら、戻したうえで、時間を置いて手順 1 からやり直す
