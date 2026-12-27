# テストの口と下限 — 足し方と、残る限界

`test:scripts` / `test:workflows` / `test:hooks` は、判定器 `scripts/assert-test-files.mjs` と `scripts/assert-test-results.mjs` を通し、失敗か時間切れがあるか、通った件数が下限を割るか、skip / todo があれば落ちる。`test:gate` は、その判定器自身を検証する。

仕組みと理由は、それぞれのファイルの冒頭と該当箇所のコメントにある(判定器の 2 本、`scripts/__tests__/gate/assert-test-scripts.test.mjs`、`scripts/__tests__/check-scripts.test.mjs`、`scripts/__tests__/workflows/vrt-targets.test.mjs`)。この文書には、下限の決め方、テストを足すときの手順、CI では止まらない形を置く。

workflow のテストが YAML を読む共通部分 `scripts/__tests__/helpers/workflow-yaml.mjs` は、姉妹リポと同じ中身にしている(このリポで使わない関数は外してある)。

## 下限の決め方

下限の値は `package.json` と、もう一方の口のテストにある定数の 2 か所にある。ここには写さない。

| 口 | 下限 | 定数の置き場 |
|---|---|---|
| `test:scripts` | 実測ちょうど | `vrt-targets.test.mjs` の `SCRIPT_TESTS` |
| `test:workflows` | 実測ちょうど | `check-scripts.test.mjs` の `WORKFLOW_TESTS` |
| `test:hooks` | 境界値(総数 − 最小ファイルの本数 + 2) | `vrt-targets.test.mjs` の `HOOK_TESTS_FLOOR` |
| `test:gate` | 判定器を通さない。自己計数と静的数で見る | gate ファイルと `vrt-targets.test.mjs` の `GATE_TESTS` |

- 定数をもう一方の口に置くのは、自分自身を縛ると、ファイルごと消えたときに縛りも消えるため
- `test:scripts` を実測ちょうどにしているのは、`check-consistency.ts` の検査が層ごとに 4 本の `gate()` に分かれており、1 行消すとその層が丸ごと無防備になるため。`gate()` は 1 本で 2 テストなので、消えれば下限を割る
- `test:hooks` は、空のファイルも `node --test` が 1 pass と数えるので、どの 1 ファイルを空にしても割る値にしている。実測との差があってよいが、最小のファイルからの削除は、差の分だけ見逃す(下の「残る限界」)

## テストを足すとき

1. テストは行頭の `test(` で登録する。`node:test` の取り込みは `import test from "node:test";` か `const test = require("node:test");` だけにする
2. `package.json` の下限と、上の表の定数の両方を直す。片方だけだと相手の口が赤になる。`test:hooks` は、最小のファイル以外に足したときだけ動く
3. 書き方で赤になるもの: `test ("x")` のような空白入りは `oxfmt --check` が止める。変数に入れた正規表現の `RE.test(x)` は、テストの登録と取り違えられて赤になるので、正規表現リテラルの直後の `.test(` にする

## 残る限界

CI は緑のままなので、レビューで diff を見て見つける。ガード本体(判定器・gate ファイル・`package.json` の script・上の表の定数)の編集として出るものと、普通のテストファイルの編集としてしか出ないものがある。

### 下限の相互固定

塞げるのは「片方だけを静かに薄める」まで。次の形は通る。

- 相手側の定数まで書き換える 3 手目を足す
- 相互固定している 2 つの口の script に、同時に ` || true` を足す(`package.json` の 2 行)。誰も赤にならない
- `test:hooks` の最小のファイルから、2 本だけ残してテストを消す(2026-12-25 の実測: `branch-guard.test.cjs` の 10 本中 8 本を消しても緑)。**ガード本体の編集は出ない**

### 判定器の自己検証(`test:gate`)

- 判定器の故障と `test:gate` の無力化は、どの組でも 2 ファイルへの明示的な編集で通る
- 実運用の引数だけに反応する早期 return(`if (minPass > 20) return 0;`)は、小さな fixture では検出できない
- gate ファイルで禁じている `process.exit(` と `process.exitCode` の書き方は、`vrt-targets.test.mjs` が列挙した形だけ

### 行頭以外の `test(` の検査

- 代入の別名(`const t = test; t(`)は見えない。以後その 1 本ぶんの削除が無音になる。**ガード本体の編集は出ない**
