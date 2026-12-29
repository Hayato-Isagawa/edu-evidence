#!/usr/bin/env node
/**
 * PreToolUse hook (Edit | Write | MultiEdit) — frontmatter immutable guard.
 *
 * Blocks silent edits to high-stakes frontmatter fields in
 * src/content/strategies/*.md and src/content/columns/*.md.
 *
 * Protected fields (a change in the value's text, quotes aside → permissionDecision="ask"):
 *   - sourceUrl              (CONTENT_GUIDELINES Rule 1.2b: primary research only)
 *   - monthsGained           (effect-size months)
 *   - evidenceStrength
 *   - cost
 *   - cohensD                (Hattie's d, under evidence.hattie)
 *   - strength               (under evidence.{eef,japan})
 *   - studies                (methodology.studies)
 *   - sampleSize             (methodology.sampleSize)
 *   - effectSize             (methodology.effectSize)
 *   - year                   (methodology.primaryEvidenceReview.year)
 *   - authors                (methodology.primaryEvidenceReview.authors)
 *   - url                    (methodology.primaryEvidenceReview.url)
 *   - archivedAt             (evidence.eef.archivedAt: freezes the source out of check:source-sync)
 *
 * 比べるのは、ディスクの現物と、編集を当てた後のファイル全体(Write は content)の frontmatter。
 * old_string と new_string だけを比べると、`monthsGained` の数字だけ・`sourceUrl` の末尾だけの
 * 置き換えには、キー名が現れないので見えない。
 * 編集後を組み立てられない・現物を読めない・frontmatter を切り出せない・比べ終わらないときは
 * 確認を出す。ただし、機体がとても詰まったときと、入力がとても大きいときは、確認が出ないことが
 * ある(CHECK_TIMEOUT_MS の上のコメント)。
 *
 * 読む書き方の目安(正確な条件は、下の関数とテストを見る):
 *   - 行頭(字下げと `- ` の後ろを含む)の `キー: 値` で、値がその行で終わるもの
 *   - 保護キーがほかの形で書かれていたら、値を推測せず、frontmatter が変わる編集に確認を出す。
 *     例: 深い字下げの次の行へ続く値・引用符つきのキー・1 行のフロー形式・エイリアス・
 *     値の後ろのコメント
 *
 * 見えないことがある変化の例。ほかの書き方にもありうる:
 *   - 値の並びが同じまま、属する先だけが変わる(`eef:` を `japan:` に書き換えるなど)
 *   - 値の行はそのままで、Astro が読む範囲や意味から外れる(`--- 出典 ---` のように `---` で
 *     始まる行を前に足す、`memo: |` や複数行の引用符の中に入れる)
 *   - 引用符の有無だけが変わる(`5` と `"5"`。型は変わる)
 *   - 値やコロンが次の行にあり、その行の字下げが深くない(`authors:` と同じ字下げの `- A`、
 *     複数行のフロー形式)
 *   - エスケープで書いたキー名、`? キー` の形、エイリアスでまとめて差し替えた親の項目
 *   - Write での新規作成(比べる相手が無い。Edit での新規作成は、足した値を確認する)
 *
 * 値が同じでも確認を出すことがある例。文章の中かどうか、コメントかどうかを見分けないため:
 *   - 文章やほかのキーの名前に、保護キーの名前とコロンがある
 *     (`note: "教材費(cost: 低い)"`、`image-url: x`、ブロック文字列の中の `cost: 3 です`)
 *   - 保護キーの次の行に、深く字下げしたコメントがある
 *
 * Backed by DELEGATE-52 (arxiv 2604.15597) — sparse silent corruption
 * (Claude 4.6 Opus 26.9% rate) most often targets numeric/URL frontmatter.
 */

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { Worker } = require("node:worker_threads");

const PROTECTED_KEYS = [
  "sourceUrl",
  "monthsGained",
  "evidenceStrength",
  "cost",
  "cohensD",
  "strength",
  "studies",
  "sampleSize",
  "effectSize",
  "year",
  "authors",
  "url",
  // 1 行足すだけで月次の check:source-sync の対象から外れる(docs/source-sync-protocol.md
  // 「凍結した出典」)。外したことはレポートに列挙されるが、足す瞬間にも確認を出す。
  "archivedAt",
];

const FRONTMATTER_RE = /^---\s*\n([\s\S]*?)\n---\s*(?:\n|$)/;
const TARGET_PATH_RE =
  /(?:^|\/)src\/content\/(strategies|columns)\/[^/]+\.(md|mdx)$/i;

function extractFrontmatter(s) {
  if (!s) return null;
  const m = s.match(FRONTMATTER_RE);
  return m ? m[1] : null;
}

// 保護キーの値。旧 `key:[ \t]*(.+?)[ \t]*$` と同じ値を線形で取る: 前後の [ \t] を落とし、
// 空白だけの値は最後の 1 文字、空なら値なし。正規表現で `(.+?)` と `[ \t]*$` を隣り合わせると、
// 値の途中の長い空白で 2 乗になる(32KB で 2.3〜2.6 秒)。
function valueAfterColon(rest) {
  if (!rest) return null;
  const isBlank = (c) => c === " " || c === "\t";
  let i = 0;
  while (i < rest.length && isBlank(rest[i])) i++;
  if (i === rest.length) return rest[rest.length - 1];
  let j = rest.length;
  while (j > i && isBlank(rest[j - 1])) j--;
  return rest.slice(i, j);
}

function captureProtectedFields(fm) {
  if (!fm) return new Map();
  const map = new Map();
  for (const key of PROTECTED_KEYS) {
    // 前置きを `[ \t]*(?:-[ \t]*)?` にしてある。以前の `\s*-?\s*` は
    // **隣り合う 2 つの `*` が空白を分け合える**ため探索が O(N²) に落ちる。
    // 実測(保護キー 12 本を走査、本機 Node 24):
    //          4KB      16KB      32KB
    //   旧    317ms   5,094ms  20,376ms
    //   新    0.2ms     0.8ms    1.6ms
    // `-` を伴う場合だけ 2 つ目の空白列を許すと分割の曖昧さが消えて線形になる。
    // `\s` を `[ \t]` に置き換えるだけでは直らない(32KB で 19,392ms。分割の曖昧さが残る)。
    // 抽出結果は実データで完全一致(strategies + columns 105 本 × 保護キー 12 本
    // × frontmatter 窓 / 全文窓 = 2,520 比較で差分 0)。合成入力では 2 種類だけ差が出て、
    // **どちらも新形の方が正しい**:
    //   1. **値が空のキー**。`\s` は改行を跨げるので、旧形は `sourceUrl:` の値として
    //      **次の行をまるごと**拾っていた(`sourceUrl:\nmonthsGained: 5` → `monthsGained: 5`)。
    //      空のまま次の行を編集すると before/after が変わり、**無関係な ask が出る**。
    //   2. `\s` に含まれて `[ \t]` に含まれない非改行文字(全角空白・NBSP・垂直タブ・
    //      フォームフィード)でインデントした行。旧形はそれを `sourceUrl` として拾うが、
    //      YAML から見るとキー名自体が別物(`　sourceUrl`)なので拾う方が誤り。
    //
    // 詰めておく理由: 旧形は 16KB の空白で既に 5 秒を超えていた。このガードでは、
    // 比べる処理が CHECK_TIMEOUT_MS で打ち切られ、変わった値の出ない確認になる。
    // 同じ式を使う bash-frontmatter-guard.cjs には打ち切りが無いので、settings.json の
    // timeout を超えると hook ごと止められ、知らせが出ない。
    const re = new RegExp(`^[ \\t]*(?:-[ \\t]*)?${key}:(.*)$`, "gm");
    const values = [];
    for (const m of fm.matchAll(re)) {
      const v = valueAfterColon(m[1]);
      if (v !== null) values.push(v.replace(/^["']|["']$/g, ""));
    }
    if (values.length) map.set(key, values);
  }
  return map;
}

function diffMaps(beforeM, afterM) {
  const allKeys = new Set([...beforeM.keys(), ...afterM.keys()]);
  const diffs = [];
  for (const key of allKeys) {
    const before = beforeM.get(key) ?? [];
    const after = afterM.get(key) ?? [];
    const beforeStr = JSON.stringify(before);
    const afterStr = JSON.stringify(after);
    if (beforeStr !== afterStr) {
      diffs.push({ key, before, after });
    }
  }
  return diffs;
}

// `キー: 値` の値として、この行だけで読み切れる形。captureProtectedFields は引用符を片側だけでも
// 外して比べるので、閉じていない引用符・エスケープ・値の後ろのコメントがあると、値が変わっても
// 同じに見えることがある。YAML で別の意味を持つ記号で始まる値も、ここでは読めない形とみなす。
const ONE_LINE_VALUE_RE =
  /^(?:"[^"\\]*"|'[^']*'|[^\s"'|>&*!{}[\]#%@`,?](?:(?:(?![ \t]#).)*[^"'])?)$/;

// 保護キーが、captureProtectedFields で値を読み切れない形で書かれている行。
// YAML を推測で展開する代わりに、ここに当たれば確認を出す側に倒す。
function unreadableLines(fm) {
  const names = PROTECTED_KEYS.join("|");
  const mention = new RegExp(`(?:^|[^\\w])(?:${names})["']?[ \\t]*:`);
  const plain = new RegExp(
    `^([ \\t]*(?:-[ \\t]*)?)(?:${names}):(?:[ \\t](.*))?$`
  );
  const indent = (line) => line.search(/[^ \t]/);
  const lines = fm.split("\n");
  // 次の空でない行の字下げ。後ろから 1 回で求める(空行が続いても 2 乗にしない)
  const nextIndent = [];
  let below = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    nextIndent[i] = below;
    if (indent(lines[i]) >= 0) below = indent(lines[i]);
  }
  return lines.filter((line, i) => {
    if (!mention.test(line) || line[indent(line)] === "#") return false;
    const m = line.match(plain);
    if (!m || nextIndent[i] > m[1].length) return true;
    const value = valueAfterColon(m[2])?.trim();
    return Boolean(value) && !ONE_LINE_VALUE_RE.test(value);
  });
}

// 値を確かめられないこと。pairs は、確認の画面に出す前後の文字列
const unverified = (note, pairs = []) => ({ note, pairs });

// 編集を当てられないこと。前後の文字列は、ファイルの途中から始まる断片になる
const unapplied = (note, edits) => ({
  note,
  pairs: edits.map((e) => [toLf(e?.old_string), toLf(e?.new_string)]),
  fragment: true,
});

// 編集前後のファイル全体を比べる。
function evaluatePair(before, after) {
  const beforeFm = extractFrontmatter(before);
  const afterFm = extractFrontmatter(after);
  const [x, y] = [beforeFm ?? before, afterFm ?? after];
  const diffs = diffMaps(
    captureProtectedFields(x),
    captureProtectedFields(y)
  ).map(({ key }) => ({
    key,
    before: labelledValues(x, key),
    after: labelledValues(y, key),
  }));
  // 編集前が空(新規作成)なら、読めない値は無い
  const lostBefore = beforeFm === null && before !== "";
  if (lostBefore || afterFm === null) {
    const side = lostBefore ? "before the edit" : "after the edit";
    diffs.unshift(
      unverified(`frontmatter block not found: ${side}`, [[before, after]])
    );
  } else if (beforeFm !== afterFm) {
    const odd = new Set(
      [beforeFm ?? "", afterFm].flatMap((fm) => unreadableLines(fm))
    );
    if (odd.size)
      diffs.unshift(
        unverified(
          `protected key written in a form this guard does not read: ${[...odd].join(" / ")}`,
          [[beforeFm ?? "", afterFm]]
        )
      );
  }
  return diffs;
}

// Edit は CRLF のファイルを LF に直してから当てる(書き戻すときに CRLF へ戻す)
const toLf = (s) => String(s ?? "").replaceAll("\r\n", "\n");

// Claude Code の Edit と同じ当て方をする(2.1.358 で実測):
//   - `$&` などの置換パターンは解釈しない(`String.prototype.replace` に文字列を渡さない)
//   - new_string が空で old_string が改行で終わらないとき、`old_string + 改行` があれば
//     改行ごと消す。次の行が前の行につながるので、隣の行のキーが消えることがある
// 後者は版で変わりうるので、呼び出し側が eatNewline の両方で当てて比べる。
//
// 当てられなければ理由を返す。どれも Edit 自身が hook より前に拒否する。hook まで届くのは、
// Edit が曲がった引用符などを読み替えて当てるときで、編集後の姿をここでは決められない。
function applyEdit(content, edit, eatNewline) {
  let oldS = toLf(edit?.old_string);
  const newS = toLf(edit?.new_string);
  if (!oldS)
    return content
      ? { problem: "old_string is empty but the file is not" }
      : { text: newS };
  const hits = content.split(oldS).length - 1;
  if (hits === 0) return { problem: "old_string is not in the file as is" };
  if (hits > 1 && edit.replace_all !== true)
    return { problem: `old_string matches ${hits} places in the file` };
  if (
    eatNewline &&
    !newS &&
    !oldS.endsWith("\n") &&
    content.includes(`${oldS}\n`)
  )
    oldS += "\n";
  return { text: content.split(oldS).join(newS) };
}

function evaluateEdits(current, edits) {
  for (const eatNewline of [true, false]) {
    let after = current;
    for (const [i, e] of edits.entries()) {
      const { text, problem } = applyEdit(after, e, eatNewline);
      if (problem)
        return [
          unapplied(`${problem} (edit ${i + 1} of ${edits.length})`, edits),
        ];
      after = text;
    }
    const diffs = evaluatePair(current, after);
    if (diffs.length) return diffs;
  }
  return [];
}

// 比較対象はディスク上の現物。読めない理由で挙動を分ける:
//   ファイルが無い   → 新規作成。Write は比較対象が無いので通す。Edit は空のファイルに当てて、
//                      足した値を確認する(old_string があるなら新規作成ではないので、下と同じ)
//   それ以外の失敗   → 検証できない。通さずに確認を出す(fail-safe)
function evaluatePayload(toolName, toolInput, absPath) {
  const edits =
    toolName === "Edit"
      ? [toolInput]
      : toolName === "MultiEdit" && Array.isArray(toolInput?.edits)
        ? toolInput.edits
        : [];
  let current;
  try {
    current = toLf(fs.readFileSync(absPath, "utf8"));
  } catch (err) {
    const created = err?.code === "ENOENT" && !edits[0]?.old_string;
    if (created && toolName === "Write") return [];
    if (!created)
      return [
        unapplied(
          `current file is unreadable: ${err?.code || "read error"}`,
          edits
        ),
      ];
    current = "";
  }
  return toolName === "Write"
    ? evaluatePair(current, toLf(toolInput?.content))
    : evaluateEdits(current, edits);
}

// 値は省略せずに全部出す。先頭だけを出すと、後ろだけが違う値の before と after が同じ文字列に
// なり、何を確認すればよいか分からない(effectSize や sampleSize には 100 字を超える値がある)。
const fmtVal = (arr) => (arr.length ? arr.join(" | ") : "∅");

const KEY_LINE_RE = /^([ \t]*(?:-[ \t]+)?)([^\s:#]+):(?:[ \t]|$)/;

// 保護キーの親になる項目
const PARENT_NAMES = [
  "evidence",
  "eef",
  "japan",
  "hattie",
  "methodology",
  "primaryEvidenceReview",
];

// 断片の 1 行目は、行の途中から始まっていることがあり、字下げもキー名も当てにならない。
// 親とみなすのは、既知の項目で、次の行が字下げされているときだけ。そのときの字下げは
// 「次の行より浅い」としか分からない。
function firstLineColumn(lines, i, m) {
  if (!PARENT_NAMES.includes(m[2])) return Infinity;
  const next = lines.slice(i + 1).find((l) => l.trim()) ?? "";
  const column = next.search(/[^ \t]/);
  return column > 0 ? column - 1 : Infinity;
}

// 各行に、属する項目の名前(`evidence.eef` など)を添える。字下げだけから求める目安で、
// 画面に出すためだけに使う(確認を出すかどうかは、これで決めない)。
function withParents(text, fragment = false) {
  const parents = [];
  const lines = text ? text.split("\n") : [];
  const first = fragment ? lines.findIndex((l) => l.trim()) : -1;
  return lines.map((line, i) => {
    const at = line.search(/[^ \t]/);
    if (at < 0 || line[at] === "#") return { line, parent: "" };
    const m = line.match(KEY_LINE_RE);
    const column =
      i === first && m ? firstLineColumn(lines, i, m) : m ? m[1].length : at;
    while (parents.length && parents.at(-1).column >= column) parents.pop();
    const parent = parents.map((p) => p.name).join(".");
    if (m && column < Infinity) parents.push({ column, name: m[2] });
    return { line, parent };
  });
}

const label = (parent, s) => (parent ? `[${parent}] ${s}` : s);

// 変わったキーの値を、変わっていないものも含めて全部、属する項目の名前つきで並べる。
// 変わった値だけを選ぶと、値が増減したときに、どれが変わったのかを取り違えて出すことがある。
const labelledValues = (text, key) =>
  withParents(text)
    .filter(({ line }) => line.includes(`${key}:`))
    .flatMap(({ line, parent }) =>
      (captureProtectedFields(line).get(key) ?? []).map((v) => label(parent, v))
    );

// 行の差分(最長共通部分列)。出さなかった行は、前後で同じ順に同じ項目の下にある。
// 大きすぎるときは差分を取らず、両端の同じ行だけを除いて全部出す。
const MAX_DIFF_CELLS = 1_000_000;
function changedLines(before, after) {
  const same = (p, q) => p.line === q.line && p.parent === q.parent;
  let [a, b] = [before, after];
  let head = 0;
  while (head < a.length && head < b.length && same(a[head], b[head])) head++;
  [a, b] = [a.slice(head), b.slice(head)];
  let tail = 0;
  while (
    tail < a.length &&
    tail < b.length &&
    same(a.at(-1 - tail), b.at(-1 - tail))
  )
    tail++;
  [a, b] = [a.slice(0, a.length - tail), b.slice(0, b.length - tail)];
  const width = b.length + 1;
  if ((a.length + 1) * width > MAX_DIFF_CELLS) return [a, b];
  const common = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      common[i * width + j] = same(a[i], b[j])
        ? common[(i + 1) * width + j + 1] + 1
        : Math.max(common[(i + 1) * width + j], common[i * width + j + 1]);
  const [removed, added] = [[], []];
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && same(a[i], b[j])) {
      i++;
      j++;
    } else if (
      j === b.length ||
      (i < a.length && common[(i + 1) * width + j] >= common[i * width + j + 1])
    )
      removed.push(a[i++]);
    else added.push(b[j++]);
  }
  return [removed, added];
}

// 空行と行末の空白は、そのまま出すと見えないので言葉にする
function fmtLine({ line, parent }) {
  const text = line.trimEnd();
  const extra = line.length - text.length;
  return label(
    parent,
    `${text || "(blank line)"}${extra ? ` (+${extra} trailing whitespace)` : ""}`
  );
}

// 確かめられなかった編集の前後。変わった行だけを、省略せずに出す
const fmtPair = (pair, fragment) => {
  const [x, y] = changedLines(...pair.map((s) => withParents(s, fragment)));
  return x.length || y.length
    ? [x, y].map((lines) => lines.map(fmtLine).join("\n") || "∅")
    : ["(no line differs)", "(no line differs)"];
};

function buildReason(diffs, filePath) {
  const lines = [];
  const notes = diffs.filter((d) => d.note);
  const changed = diffs.filter((d) => !d.note);
  if (notes.length)
    lines.push(
      `[frontmatter-immutable] Cannot verify protected fields in ${filePath}:`
    );
  for (const { note, pairs, fragment } of notes) {
    lines.push(`  ${note}`);
    for (const [before, after] of pairs.map((p) => fmtPair(p, fragment)))
      lines.push(`    before: ${before}`, `    after:  ${after}`);
  }
  if (changed.length)
    lines.push(
      `[frontmatter-immutable] Protected fields changed in ${filePath}:`
    );
  for (const d of changed) {
    lines.push(`  ${d.key}:`);
    lines.push(`    before: ${fmtVal(d.before)}`);
    lines.push(`    after:  ${fmtVal(d.after)}`);
  }
  lines.push("");
  lines.push(
    "Frontmatter values back claims that readers act on (effect sizes,"
  );
  lines.push(
    "strengths, primary research URLs). Confirm a primary research source"
  );
  lines.push(
    "(CONTENT_GUIDELINES Rule 1.2b: sourceUrl is primary research only) before applying."
  );
  return lines.join("\n");
}

// 対象の編集なら入力を、対象外か読めない入力なら null を返す
function targetInput(inputOrRaw) {
  let input;
  try {
    input =
      typeof inputOrRaw === "string"
        ? inputOrRaw.trim()
          ? JSON.parse(inputOrRaw)
          : {}
        : inputOrRaw || {};
  } catch {
    return null;
  }
  return ["Edit", "Write", "MultiEdit"].includes(input?.tool_name) &&
    TARGET_PATH_RE.test(String(input?.tool_input?.file_path || ""))
    ? input
    : null;
}

function ask(diffs, input) {
  const reason = buildReason(diffs, String(input.tool_input.file_path));
  const stdout = JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: reason,
    },
  });
  return { exitCode: 0, stdout, stderr: reason };
}

function run(inputOrRaw, _options = {}) {
  const input = targetInput(inputOrRaw);
  if (!input) return { exitCode: 0 };
  const filePath = String(input.tool_input.file_path);
  const absPath = path.resolve(String(input.cwd || ""), filePath);
  const diffs = evaluatePayload(input.tool_name, input.tool_input, absPath);
  return diffs.length ? ask(diffs, input) : { exitCode: 0 };
}

// 比べる処理は子プロセスで走らせ、終わらなければ確認を出す。hook 自身が settings.json の
// `timeout: 5`(秒)を超えるかメモリ不足で落ちると、確認が出ないまま編集が通る。入力の作り方で
// 遅くなる処理・大きくなる出力はいくつもあるので、1 つずつ上限を置かずに、ここでまとめて受ける。
// 起動が遅れても 5 秒に間に合うように、打ち切りは hook の起動からも数える。
// それでも確認が出ないことがある: 入力の JSON は hook 自身が読むので、とても大きいと打ち切りが
// 効かない。Node が動き出すまでの遅れは数えられない。機体がとても詰まると、打ち切りも時間どおり
// には効かない。
const CHECK_TIMEOUT_MS = 3000;
const CHECK_DEADLINE_MS = 4300;
const CHECK_HEAP_MB = 512;
const CHECK_OUTPUT_BYTES = 8 * 1024 * 1024;

const timeLeft = () => {
  const left = Math.floor(CHECK_DEADLINE_MS - performance.now());
  return Math.max(1, Math.min(CHECK_TIMEOUT_MS, left));
};

// 親だけが外から止められると、子を打ち切る相手がいなくなる。比べる処理の間はタイマーが動かない
// ので、別のスレッドから止める
function stopItself() {
  new Worker(
    `setTimeout(() => process.kill(process.pid, "SIGKILL"), ${CHECK_TIMEOUT_MS + 500})`,
    { eval: true }
  ).unref();
}

function runGuarded(raw) {
  const input = targetInput(raw);
  if (!input) return { exitCode: 0 };
  const res = spawnSync(
    process.execPath,
    [`--max-old-space-size=${CHECK_HEAP_MB}`, __filename, "--check"],
    {
      input: raw,
      encoding: "utf8",
      timeout: timeLeft(),
      killSignal: "SIGKILL",
      maxBuffer: CHECK_OUTPUT_BYTES,
    }
  );
  if (!res.error && res.status === 0)
    return { exitCode: 0, stdout: res.stdout, stderr: res.stderr };
  const why = res.error?.code || res.signal || `exit ${res.status}`;
  return ask(
    [
      unverified(
        `the check did not finish (${why}), so changed values are not listed here`
      ),
    ],
    input
  );
}

module.exports = {
  run,
  extractFrontmatter,
  captureProtectedFields,
  diffMaps,
  unreadableLines,
  changedLines,
  withParents,
  PROTECTED_KEYS,
  TARGET_PATH_RE,
  CHECK_TIMEOUT_MS,
  CHECK_DEADLINE_MS,
};

if (require.main === module) {
  if (process.argv[2] === "--check") stopItself();
  let data = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (c) => {
    data += c;
  });
  process.stdin.on("end", () => {
    const out = process.argv[2] === "--check" ? run(data) : runGuarded(data);
    if (out.stdout) process.stdout.write(out.stdout);
    if (out.stderr)
      process.stderr.write(
        out.stderr.endsWith("\n") ? out.stderr : out.stderr + "\n"
      );
    // **`process.exit()` にしないこと。** stdout がパイプのとき write は非同期なので、
    // 直後に exit すると書き残しが捨てられ、判定 JSON がちょうど 65536B
    // (パイプバッファ)で切れる。切れた JSON は誰もエラーにせず、global
    // ディスパッチャは「判定ではない付随出力」として捨てて exit 0 =
    // **ask が無音で消える**。exitCode を置くだけにして、Node に flush させる。
    process.exitCode = Number.isInteger(out.exitCode) ? out.exitCode : 0;
  });
}
