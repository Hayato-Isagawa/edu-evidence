"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  run,
  extractFrontmatter,
  captureProtectedFields,
  diffMaps,
  unreadableLines,
  changedLines,
  withParents,
  TARGET_PATH_RE,
  CHECK_TIMEOUT_MS,
  CHECK_DEADLINE_MS,
} = require("../pre-edit-frontmatter-immutable.cjs");

// ガードはディスクの現物に編集を当てて比べるので、現物を一時フォルダに置いてから渡す。
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "fm-guard-"));
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
let seeds = 0;
/** text を持つファイルを置き、入力の cwd をそのフォルダにする */
const seeded = (text, input) => {
  const cwd = path.join(TMP, String(seeds++));
  const file = path.join(cwd, input.tool_input.file_path);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return { ...input, cwd };
};
const runOn = (text, input) => run(seeded(text, JSON.parse(input)));

test("TARGET_PATH_RE: matches strategies/columns paths", () => {
  assert.match("src/content/strategies/x.md", TARGET_PATH_RE);
  assert.match("src/content/columns/y.md", TARGET_PATH_RE);
  assert.match(
    "/Users/H/edu-evidence/src/content/strategies/z.md",
    TARGET_PATH_RE
  );
});

test("TARGET_PATH_RE: rejects unrelated paths", () => {
  assert.doesNotMatch("src/components/X.astro", TARGET_PATH_RE);
  assert.doesNotMatch("docs/decisions/0001.md", TARGET_PATH_RE);
  assert.doesNotMatch("README.md", TARGET_PATH_RE);
});

test("extractFrontmatter: extracts YAML block", () => {
  const md = "---\ntitle: x\nmonthsGained: 5\n---\n\n# body";
  assert.equal(extractFrontmatter(md), "title: x\nmonthsGained: 5");
});

test("extractFrontmatter: returns null when missing", () => {
  assert.equal(extractFrontmatter("# just body"), null);
});

test("captureProtectedFields: top-level scalars", () => {
  const fm =
    "title: x\nmonthsGained: 5\nevidenceStrength: 4\ncost: 2\nsourceUrl: https://example.com/a";
  const m = captureProtectedFields(fm);
  assert.deepEqual(m.get("monthsGained"), ["5"]);
  assert.deepEqual(m.get("evidenceStrength"), ["4"]);
  assert.deepEqual(m.get("cost"), ["2"]);
  assert.deepEqual(m.get("sourceUrl"), ["https://example.com/a"]);
});

test("captureProtectedFields: nested fields under evidence/methodology", () => {
  const fm = [
    "evidence:",
    "  eef:",
    "    monthsGained: 3",
    "    strength: 4",
    "  japan:",
    "    monthsGained: 5",
    "    strength: 3",
    "  hattie:",
    "    cohensD: 0.42",
    "methodology:",
    "  studies: 12",
    '  effectSize: "d=0.37"',
    "  primaryEvidenceReview:",
    '    authors: "Nickow et al."',
    "    year: 2020",
    "    url: https://doi.org/10.1234/abc",
  ].join("\n");
  const m = captureProtectedFields(fm);
  assert.deepEqual(m.get("monthsGained"), ["3", "5"]);
  assert.deepEqual(m.get("strength"), ["4", "3"]);
  assert.deepEqual(m.get("cohensD"), ["0.42"]);
  assert.deepEqual(m.get("studies"), ["12"]);
  assert.deepEqual(m.get("effectSize"), ["d=0.37"]);
  assert.deepEqual(m.get("authors"), ["Nickow et al."]);
  assert.deepEqual(m.get("year"), ["2020"]);
  assert.deepEqual(m.get("url"), ["https://doi.org/10.1234/abc"]);
});

test("diffMaps: detects changed monthsGained", () => {
  const before = new Map([["monthsGained", ["5"]]]);
  const after = new Map([["monthsGained", ["7"]]]);
  const d = diffMaps(before, after);
  assert.equal(d.length, 1);
  assert.equal(d[0].key, "monthsGained");
  assert.deepEqual(d[0].before, ["5"]);
  assert.deepEqual(d[0].after, ["7"]);
});

test("diffMaps: detects added field", () => {
  const before = new Map();
  const after = new Map([["cost", ["3"]]]);
  const d = diffMaps(before, after);
  assert.equal(d.length, 1);
  assert.equal(d[0].key, "cost");
});

test("Edit on strategy: monthsGained change fires ask", () => {
  const oldS = "---\ntitle: x\nmonthsGained: 5\n---\n\nbody";
  const newS = "---\ntitle: x\nmonthsGained: 9\n---\n\nbody";
  const input = JSON.stringify({
    tool_name: "Edit",
    tool_input: {
      file_path: "src/content/strategies/x.md",
      old_string: oldS,
      new_string: newS,
    },
  });
  const out = runOn(oldS, input);
  assert.equal(out.exitCode, 0);
  assert.ok(out.stdout);
  const parsed = JSON.parse(out.stdout);
  assert.equal(parsed.hookSpecificOutput.permissionDecision, "ask");
  assert.match(
    parsed.hookSpecificOutput.permissionDecisionReason,
    /monthsGained/
  );
});

test("Edit on strategy: sourceUrl swap fires ask", () => {
  const oldS = "---\nsourceUrl: https://nier.go.jp/a\ntitle: x\n---\n";
  const newS = "---\nsourceUrl: https://wikipedia.org/b\ntitle: x\n---\n";
  const input = JSON.stringify({
    tool_name: "Edit",
    tool_input: {
      file_path: "src/content/strategies/x.md",
      old_string: oldS,
      new_string: newS,
    },
  });
  const out = runOn(oldS, input);
  assert.equal(out.exitCode, 0);
  assert.ok(out.stdout);
  const parsed = JSON.parse(out.stdout);
  assert.match(parsed.hookSpecificOutput.permissionDecisionReason, /sourceUrl/);
});

test("Edit on strategy: prose-only change does not fire", () => {
  const oldS = "---\nmonthsGained: 5\n---\n\n本文の typo。";
  const newS = "---\nmonthsGained: 5\n---\n\n本文の typo を直した。";
  const input = JSON.stringify({
    tool_name: "Edit",
    tool_input: {
      file_path: "src/content/strategies/x.md",
      old_string: oldS,
      new_string: newS,
    },
  });
  const out = runOn(oldS, input);
  assert.equal(out.exitCode, 0);
  assert.ok(!out.stdout);
});

test("Edit on strategy: title change does not fire (not protected)", () => {
  const oldS = "---\ntitle: 古い\nmonthsGained: 5\n---\n";
  const newS = "---\ntitle: 新しい\nmonthsGained: 5\n---\n";
  const input = JSON.stringify({
    tool_name: "Edit",
    tool_input: {
      file_path: "src/content/strategies/x.md",
      old_string: oldS,
      new_string: newS,
    },
  });
  const out = runOn(oldS, input);
  assert.equal(out.exitCode, 0);
  assert.ok(!out.stdout);
});

test("Edit on non-content path: skips entirely", () => {
  const oldS = "---\nmonthsGained: 5\n---\n";
  const newS = "---\nmonthsGained: 9\n---\n";
  const input = JSON.stringify({
    tool_name: "Edit",
    tool_input: {
      file_path: "docs/decisions/0001.md",
      old_string: oldS,
      new_string: newS,
    },
  });
  const out = runOn(oldS, input);
  assert.equal(out.exitCode, 0);
  assert.ok(!out.stdout);
});

test("Edit on column: lastVerified is not protected (allowed)", () => {
  const oldS =
    '---\ntitle: x\ndate: "2026-04-01"\nlastVerified: "2026-04-01"\n---\n';
  const newS =
    '---\ntitle: x\ndate: "2026-04-01"\nlastVerified: "2026-05-04"\n---\n';
  const input = JSON.stringify({
    tool_name: "Edit",
    tool_input: {
      file_path: "src/content/columns/y.md",
      old_string: oldS,
      new_string: newS,
    },
  });
  const out = runOn(oldS, input);
  assert.equal(out.exitCode, 0);
  assert.ok(!out.stdout);
});

test("MultiEdit: any edit changing protected field fires", () => {
  const input = JSON.stringify({
    tool_name: "MultiEdit",
    tool_input: {
      file_path: "src/content/strategies/x.md",
      edits: [
        { old_string: "本文 typo", new_string: "本文 typo 直し" },
        {
          old_string: "---\nmonthsGained: 5\n---\n",
          new_string: "---\nmonthsGained: 7\n---\n",
        },
      ],
    },
  });
  const out = runOn("---\nmonthsGained: 5\n---\n本文 typo\n", input);
  assert.equal(out.exitCode, 0);
  assert.ok(out.stdout);
  const parsed = JSON.parse(out.stdout);
  assert.match(
    parsed.hookSpecificOutput.permissionDecisionReason,
    /monthsGained/
  );
});

test("Quoted string values: quotes stripped from comparison", () => {
  const fm1 = captureProtectedFields('authors: "Nickow et al."');
  const fm2 = captureProtectedFields("authors: 'Nickow et al.'");
  assert.deepEqual(fm1.get("authors"), fm2.get("authors"));
});

test("Malformed JSON does not crash", () => {
  const out = run("not json");
  assert.equal(out.exitCode, 0);
  // edits の無い MultiEdit は何も変えない
  const input = {
    tool_name: "MultiEdit",
    tool_input: { file_path: "src/content/strategies/x.md" },
  };
  assert.deepEqual(run(seeded("---\ncost: 1\n---\n", input)), { exitCode: 0 });
});

test("Other tool names ignored", () => {
  const out = run(JSON.stringify({ tool_name: "Bash", tool_input: {} }));
  assert.equal(out.exitCode, 0);
});

// --- 実際の Edit が送る形（`---` フェンス無し） -------------------------
//
// 2026-08-09 の独立レビューで見つかった回帰。既存テストは全て
// "---\nkey: v\n---" というフェンス付き文字列を与えていたため、
// evaluatePair が extractFrontmatter の失敗時に [] を返していたことに
// 誰も気づけなかった。実際の Edit の old_string / new_string は
// 編集した数行だけで、フェンスを含まないのが普通なので、
// **このガードは実運用でほぼ発火していなかった**。
//
// 姉妹リポの edu-watch は最初から fallback を持っていた。

const { PROTECTED_KEYS } = require("../pre-edit-frontmatter-immutable.cjs");

const FILLER = "\n---\n\n本文\n";
const editOn = (filePath, oldStr, newStr, text = `---\n${oldStr}${FILLER}`) =>
  JSON.stringify(
    seeded(text, {
      tool_name: "Edit",
      tool_input: {
        file_path: filePath,
        old_string: oldStr,
        new_string: newStr,
      },
    })
  );

const STRATEGY = "src/content/strategies/x.md";
const fired = (out) =>
  out.exitCode === 2 ||
  Boolean(out.stdout && out.stdout.includes("permissionDecision"));

test("フェンス無しの Edit チャンクでも保護フィールドの変更を検知する", () => {
  assert.equal(
    fired(run(editOn(STRATEGY, "monthsGained: 5", "monthsGained: 9"))),
    true
  );
});

// 期待するキーはここに直書きする。PROTECTED_KEYS をそのまま回すと、
// 実装からキーを 1 つ削っても for が短くなるだけでテストは緑のまま通る
// (実測: sampleSize を消しても 41/41 緑だった)。
const EXPECTED_PROTECTED_KEYS = [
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
  "archivedAt",
];

test("保護キーの一覧が意図どおり(増減したらここも直す)", () => {
  assert.deepEqual(
    [...PROTECTED_KEYS].sort(),
    [...EXPECTED_PROTECTED_KEYS].sort()
  );
});

test("フェンス無しでも保護キー全てを検知する", () => {
  // 1 つでも漏れると、そのキーだけ黙って書き換えられる。
  for (const key of EXPECTED_PROTECTED_KEYS) {
    const out = run(editOn(STRATEGY, `${key}: 111`, `${key}: 222`));
    assert.equal(fired(out), true, `${key} が検知されていない`);
  }
});

test("archivedAt を新たに足す編集(前に無い)も検知する", () => {
  // 値の書き換えではなく追加。before 側にキーが無くても diff に出ること。
  const out = run(
    editOn(
      STRATEGY,
      "    strength: 4\n",
      '    strength: 4\n    archivedAt: "2020-10-30"\n'
    )
  );
  assert.equal(fired(out), true);
});

test('リスト項目の形（"- key: v"）でも検知する', () => {
  assert.equal(
    fired(run(editOn(STRATEGY, "  - year: 2019", "  - year: 2021"))),
    true
  );
});

test("本文だけの編集は誤検知しない", () => {
  const out = run(
    editOn(
      STRATEGY,
      "この指導法は有効です。",
      "この指導法は有効でした。",
      `---\nmonthsGained: 5${FILLER}この指導法は有効です。\n`
    )
  );
  assert.equal(fired(out), false);
});

test("保護フィールドを含まない frontmatter の編集は誤検知しない", () => {
  const out = run(editOn(STRATEGY, "title: むかしの題", "title: あたらしい題"));
  assert.equal(fired(out), false);
});

test("対象外パスならフェンス無しでも素通りする", () => {
  const out = run(
    editOn("src/lib/util.ts", "monthsGained: 5", "monthsGained: 9")
  );
  assert.equal(fired(out), false);
});

// --- 探索コスト -----------------------------------------------------------
//
// 遅くなると、比べる処理が途中で打ち切られ、変わった値の出ない確認になる。
// 空白の多い入力で二次的に膨らむ書き方に戻っていないかを見る。
//
// **サイズと閾値は実測で決めた**(本機 Node 24、保護キー 12 本):
//   32KB / 線形       1.6ms
//   32KB / 全キー二次  20,376ms
//   32KB / 1 キーだけ二次  1,696ms   ← 部分的な退行もこの閾値で捕まる
// 16KB では 1 キーだけの退行が 423ms で閾値を割らない。逆に 256KB まで広げると
// 検知力は変わらないまま、赤になるまでに 20 分かかる。
test("空白の多い入力でも探索が線形にとどまる", () => {
  const started = process.hrtime.bigint();
  captureProtectedFields(" ".repeat(32 * 1024));
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  assert.ok(
    ms < 500,
    `32KB の空白に ${ms.toFixed(0)}ms かかった(二次挙動の疑い)`
  );

  // 値の途中に長い空白を挟む行。値の捕獲と行末の空白が重なると 2 乗になる(32KB で 2.3〜2.6 秒)
  const t0 = process.hrtime.bigint();
  captureProtectedFields(`url: a${" ".repeat(32 * 1024)}b`);
  const inLine = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.ok(
    inLine < 500,
    `値の中の 32KB の空白に ${inLine.toFixed(0)}ms かかった`
  );

  // 線形にしても値の取り方は変えない: 前後の空白を落とす・空白だけなら最後の 1 文字・空なら値なし
  assert.deepEqual(
    [
      ...captureProtectedFields(
        "url: a  b \t\nsourceUrl:  \t\ncost:\nyear:'2020'"
      ),
    ],
    [
      ["sourceUrl", ["\t"]],
      ["year", ["2020"]],
      ["url", ["a  b"]],
    ]
  );
});

// --- CLI 配線 -----------------------------------------------------------
// run() の戻り値だけを見ていると、それが exit code と stdout になる経路が
// 死んでも気づけない。フックは本番では子プロセスとして起動される。

const { spawn, spawnSync } = require("node:child_process");
const HOOK = path.join(__dirname, "..", "pre-edit-frontmatter-immutable.cjs");

const runHook = (hook, payload, ...args) =>
  spawnSync(process.execPath, [hook, ...args], {
    input: payload,
    encoding: "utf8",
  });
/** pairs の [前, 後] を順に置き換えた hook の写し */
const hookCopy = (name, ...pairs) => {
  let src = fs.readFileSync(HOOK, "utf8");
  for (const [from, to] of pairs) {
    assert.equal(src.split(from).length, 2, `${name}: ${from}`);
    src = src.replace(from, () => to);
  }
  const file = path.join(TMP, `${name}.cjs`);
  fs.writeFileSync(file, src);
  return file;
};
// 打ち切りの時間だけを延ばした写し。時間を見ないテストが、遅い機体で時間切れに化けて赤に
// なるのを防ぐ
const PATIENT = hookCopy(
  "patient",
  ["CHECK_TIMEOUT_MS = 3000", "CHECK_TIMEOUT_MS = 60_000"],
  ["CHECK_DEADLINE_MS = 4300", "CHECK_DEADLINE_MS = 60_000"]
);
const runCli = (payload) => runHook(PATIENT, payload);

test("CLI: 写しでない本物のファイルも、変更に確認を出し、無関係な入力には黙る", () => {
  const res = runHook(
    HOOK,
    editOn(STRATEGY, "monthsGained: 5", "monthsGained: 9")
  );
  assert.equal(res.status, 0);
  assert.equal(
    JSON.parse(res.stdout).hookSpecificOutput.permissionDecision,
    "ask"
  );
  assert.equal(runHook(HOOK, "{not json").stdout, "");
});

test("CLI: 保護フィールドの変更で permissionDecision を stdout に出す", () => {
  const res = runCli(editOn(STRATEGY, "monthsGained: 5", "monthsGained: 9"));
  assert.equal(res.status, 0);
  const parsed = JSON.parse(res.stdout);
  assert.equal(parsed.hookSpecificOutput.hookEventName, "PreToolUse");
  assert.equal(parsed.hookSpecificOutput.permissionDecision, "ask");
  assert.match(
    parsed.hookSpecificOutput.permissionDecisionReason,
    /monthsGained/
  );
});

test("CLI: 変更が無ければ何も出さずに 0 で終わる", () => {
  const res = runCli(editOn(STRATEGY, "title: a", "title: b"));
  assert.equal(res.status, 0);
  assert.equal(res.stdout.trim(), "");
});

test("CLI: 壊れた入力でも落ちない", () => {
  assert.equal(runCli("{not json").status, 0);
  assert.equal(runCli("").status, 0);
});

// --- 判定 JSON が切れないこと --------------------------------------------
//
// **`process.exit()` は非同期の stdout を flush しない。** stdout がパイプのとき
// write は非同期なので、直後に exit すると書き残しが捨てられ、判定 JSON が
// ちょうど 65536B(パイプバッファ)で切れる。
//
// 切れた JSON は誰もエラーにしない。global ディスパッチャの isDecision() が
// false を返し、「判定ではない付随出力」として捨てて exit 0 =
// **ask が無音で消える**。このガードが防ごうとしている失敗そのもの。
//
// 値は省略せずに出し、**値の本数にも上限が無い**ので、
// url を多数持つ frontmatter の全文書き換えでこの大きさに届く。

const manyUrls = (tag, count) =>
  Array.from(
    { length: count },
    (_, i) => `  url: https://doi.org/10.${tag}/edu.${i}`
  ).join("\n");

test("CLI: 判定が 64KB を超えても stdout が切れない", () => {
  const res = runCli(
    editOn(STRATEGY, manyUrls("1111", 1200), manyUrls("2222", 1200))
  );

  assert.equal(res.status, 0);

  // **JSON.parse を先に置く。** サイズ検査を先にすると、切断された stdout は
  // ちょうど 65536B なので「フィクスチャが小さい」と読めるメッセージで落ち、
  // **本数を増やす方向に誤誘導する**(この検査を書いた時に実際に踏んだ)。
  // 末尾の固定文も見て、切れた JSON がたまたま構文的に閉じている場合を潰す。
  const parsed = JSON.parse(res.stdout);
  assert.equal(parsed.hookSpecificOutput.permissionDecision, "ask");
  assert.match(
    parsed.hookSpecificOutput.permissionDecisionReason,
    /sourceUrl is primary research only\) before applying\.$/
  );

  // ここに来た時点で JSON は無傷。残る失敗は「フィクスチャが境界に届いていない」だけ。
  assert.ok(
    Buffer.byteLength(res.stdout) > 65536,
    `フィクスチャがパイプバッファ(65536B)に届いていない(${Buffer.byteLength(res.stdout)}B)。url の本数を増やすこと`
  );
});

// stderr も同じ epilogue を通る。judgment そのものではないが、**この hook の
// テストには stderr 側を通る CLI 検査が 1 本も無く**、`process.stderr.write` の行を
// 消してもテストが 1 件も落ちなかった(2026-08-11 の変異試験で確認)。
// 理由文が途中で切れると **何を確認すればよいか分からない ask** になるので固定する。
test("CLI: 判定の理由は stderr にも出る", () => {
  const res = runCli(editOn(STRATEGY, "monthsGained: 5", "monthsGained: 9"));
  assert.match(res.stderr, /monthsGained/);
  assert.match(
    res.stderr,
    /sourceUrl is primary research only\) before applying\.\n$/
  );
});

test("CLI: 64KB を超える判定は stderr 側も切れない", () => {
  const res = runCli(
    editOn(STRATEGY, manyUrls("1111", 1200), manyUrls("2222", 1200))
  );
  assert.match(
    res.stderr,
    /sourceUrl is primary research only\) before applying\.\n$/
  );
  assert.ok(
    Buffer.byteLength(res.stderr) > 65536,
    `フィクスチャがパイプバッファ(65536B)に届いていない(${Buffer.byteLength(res.stderr)}B)。url の本数を増やすこと`
  );
});

// --------------------------------------------------------------- Write 対応
//
// Write は差分ではなくファイル全体が届くので、ディスク上の現物と突き合わせる。
// これが無いと、Edit では捕捉される monthsGained / sourceUrl の改変が
// 「全文書き換え」では一切検知されない(2026-08-10 の横断レビューで発覚)。

let writeCounter = 0;
/** TARGET_PATH_RE にマッチするパスで実ファイルを作る。 */
function strategyFile(body) {
  const dir = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), `fm-write-${writeCounter++}-`)),
    "src",
    "content",
    "strategies"
  );
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, "x.md");
  if (body !== undefined) fs.writeFileSync(p, body);
  return p;
}

const BODY =
  "---\ntitle: a\nmonthsGained: 5\nsourceUrl: https://example.org/a\n---\n\n本文\n";
const writeOn = (filePath, content) =>
  run(
    JSON.stringify({
      tool_name: "Write",
      tool_input: { file_path: filePath, content },
    })
  );

test("Write: 保護フィールドが変わったら確認を出す", () => {
  const p = strategyFile(BODY);
  const out = writeOn(p, BODY.replace("monthsGained: 5", "monthsGained: 9"));
  assert.ok(fired(out), "Write による全文書き換えを検知できていない");
  assert.match(out.stdout, /monthsGained/);
});

test("Write: sourceUrl の差し替えも検知する", () => {
  const p = strategyFile(BODY);
  const out = writeOn(
    p,
    BODY.replace("https://example.org/a", "https://example.org/b")
  );
  assert.ok(fired(out));
});

test("Write: 保護フィールドが同じなら素通りする", () => {
  const p = strategyFile(BODY);
  assert.equal(
    fired(writeOn(p, BODY.replace("本文", "本文を推敲した"))),
    false
  );
});

test("Write: 新規作成(ENOENT)は比較対象が無いので素通りする", () => {
  const p = strategyFile(undefined); // ファイルを作らない
  assert.equal(fired(writeOn(p, BODY)), false);
});

test("Write: 現物を読めないときは素通りさせず確認を出す(fail-safe)", () => {
  const p = strategyFile(BODY);
  fs.rmSync(p);
  fs.mkdirSync(p); // 同じパスをディレクトリにして EISDIR を起こす
  const out = writeOn(p, BODY);
  assert.ok(fired(out), "読めないのに素通りしている");
  assert.match(out.stdout, /unreadable/);
});

test("Write: 対象外のパスは見ない", () => {
  assert.equal(fired(writeOn("/tmp/README.md", BODY)), false);
});

// --------------------------------------------------- 値の一部だけの編集
//
// 直す前は old_string と new_string だけを比べていたので、断片にキー名が無いと
// 値の変化が見えず、数字だけ・URL の末尾だけの Edit が確認なしで通っていた。

const PAGE = [
  "---",
  "title: 題",
  "summary: 要約",
  "monthsGained: 5",
  "source: eef",
  "sourceUrl: https://example.org/a/01",
  "evidence:",
  "  eef:",
  "    strength: 4",
  "  japan:",
  "    strength: 3",
  "methodology:",
  `  effectSize: "${"効果の説明。".repeat(30)}g = 0.67"`,
  "---",
  "",
  "本文 5 の説明",
  "cost: 3",
  "",
].join("\n");

const toolOn = (tool_name, text, tool_input) =>
  run(
    seeded(text, {
      tool_name,
      tool_input: { file_path: STRATEGY, ...tool_input },
    })
  );
const edit = (text, old_string, new_string, extra = {}) =>
  toolOn("Edit", text, { old_string, new_string, ...extra });
const multi = (text, ...pairs) =>
  toolOn("MultiEdit", text, {
    edits: pairs.map(([old_string, new_string]) => ({
      old_string,
      new_string,
    })),
  });
const write = (text, content) => toolOn("Write", text, { content });
const reasonOf = (out) =>
  JSON.parse(out.stdout).hookSpecificOutput.permissionDecisionReason;

test("部分置換: キー名を含まない断片でも、変わった値の全体を出して確認する", () => {
  for (const [oldS, newS, key, before, after] of [
    ["5\nsource:", "6\nsource:", "monthsGained", "5", "6"],
    ["01\n", "02\n", "sourceUrl", "…/01", "…/02"],
    [
      "4\n  japan",
      "2\n  japan",
      "strength",
      "[evidence.eef] 4 | [evidence.japan] 3",
      "[evidence.eef] 2 | [evidence.japan] 3",
    ],
  ]) {
    const full = (v) => v.replace("…", "https://example.org/a");
    assert.ok(
      reasonOf(edit(PAGE, oldS, newS)).includes(
        `  ${key}:\n    before: ${full(before)}\n    after:  ${full(after)}\n`
      ),
      key
    );
  }
});

test("部分置換: 長い値の後ろだけが変わっても、省略せずに前後を出す", () => {
  const reason = reasonOf(edit(PAGE, "0.67", "0.76"));
  assert.match(
    reason,
    /before: \[methodology\] (?:効果の説明。){30}g = 0\.67\n/
  );
  assert.match(
    reason,
    /after: {2}\[methodology\] (?:効果の説明。){30}g = 0\.76\n/
  );
});

test("実データの全部の保護値で、最後の 1 文字だけの Edit に確認が出る", () => {
  const root = path.resolve(__dirname, "..", "..", "..", "src", "content");
  const line = new RegExp(
    `^[ -]*(?:${EXPECTED_PROTECTED_KEYS.join("|")}): *(.*?)["']?$`,
    "gm"
  );
  // 走査が一部を飛ばしても気づけるように、別の数え方でも数える
  const total = fs
    .readdirSync(root, { recursive: true })
    .filter((rel) => `src/content/${rel}`.match(TARGET_PATH_RE))
    .flatMap((rel) => [
      ...captureProtectedFields(
        extractFrontmatter(fs.readFileSync(path.join(root, rel), "utf8"))
      ).values(),
    ])
    .flat().length;
  let values = 0;
  for (const dir of ["strategies", "columns"]) {
    for (const name of fs.readdirSync(path.join(root, dir))) {
      const file = path.join(root, dir, name);
      const text = fs.readFileSync(file, "utf8");
      const fm = extractFrontmatter(text);
      for (const m of fm.matchAll(line)) {
        const start = text.indexOf(fm) + m.index;
        const at = start + m[0].replace(/["']$/, "").length - 1;
        // 最後の 1 文字から右へ、1 か所だけに当たる長さまで伸ばした断片
        let end = at + 1;
        while (text.split(text.slice(at, end)).length !== 2) end++;
        const old_string = text.slice(at, end);
        const new_string =
          (old_string[0] === "7" ? "8" : "7") + old_string.slice(1);
        const out = run({
          tool_name: "Edit",
          tool_input: { file_path: file, old_string, new_string },
        });
        assert.ok(fired(out), `${name}: ${m[0]}`);
        values++;
      }
    }
  }
  assert.ok(total >= 500, `保護値が ${total} 個しか見つからない`);
  assert.equal(values, total);
});

test("部分置換: `- ` の後ろに空白が続いても、値の変化を見つける", () => {
  for (const dash of ["- ", "-   ", "  -\t"])
    assert.match(
      reasonOf(edit(`---\na:\n${dash}year: 2019\n---\n`, "19", "20")),
      /year:\n {4}before: \[a\] 2019\n {4}after: {2}\[a\] 2020\n/
    );
});

test("部分置換: 保護しない行と本文の編集では黙る", () => {
  for (const [oldS, newS] of [
    ["題", "別の題"],
    ["要約\n", "短い要約\n"],
    ["本文 5", "本文 6"],
    // 本文にある、保護キーと同じ形の行は値ではない
    ["cost: 3", "cost: 4"],
    // frontmatter の終わりをまたぐが、値は同じ
    ['0.67"\n---\n\n本文', '0.67"\n---\n\n新しい本文'],
  ])
    assert.equal(fired(edit(PAGE, oldS, newS)), false, oldS);
});

test("理由文には、変わったキーの値を全部、属する項目の名前つきで出す", () => {
  const text = [
    "---",
    "monthsGained: 6",
    "cost: 1",
    "evidence:",
    "  eef:",
    "    monthsGained: 6",
    "    strength: 4",
    "# 注",
    "",
    "  japan:",
    "    strength: 3",
    "---",
    "",
  ].join("\n");
  const shown = (out) =>
    reasonOf(out)
      .match(/ {2}\w+:\n {4}before: .*\n {4}after: .*/g)
      .map((s) => s.replace(/\n +(?:before|after): +/g, " → ").trim());
  // 値が増減しても、変わった値と変わっていない値を取り違えない
  assert.deepEqual(
    shown(
      edit(
        text,
        "4\n# 注\n\n  japan:\n    strength: 3",
        "2\n  japan:\n    strength: 4\n  hattie:\n    strength: 3"
      )
    ),
    [
      "strength: → [evidence.eef] 4 | [evidence.japan] 3 → [evidence.eef] 2 | [evidence.japan] 4 | [evidence.hattie] 3",
    ]
  );
  // 同じ値が並んでいても、どの項目が変わったか分かる。変わらないキー(cost)は出さない
  assert.deepEqual(
    shown(edit(text, "monthsGained: 6\ncost", "monthsGained: 7\ncost")),
    ["monthsGained: → 6 | [evidence.eef] 6 → 7 | [evidence.eef] 6"]
  );
  assert.deepEqual(shown(edit(text, "6\n    strength", "7\n    strength")), [
    "monthsGained: → 6 | [evidence.eef] 6 → 6 | [evidence.eef] 7",
  ]);
  assert.deepEqual(shown(edit(text, "\n    strength: 3", "")), [
    "strength: → [evidence.eef] 4 | [evidence.japan] 3 → [evidence.eef] 4",
  ]);
});

test("確かめられない編集では、変わった行だけを、属する項目の名前つきで出す", () => {
  const pairOn = (oldS, newS) =>
    reasonOf(edit(PAGE, `${oldS}無い`, `${newS}無い`)).match(
      /\(edit 1 of 1\)\n([\s\S]*?)\n\n/
    )[1];
  // 離れた 2 か所が変わっても、間の行は出さない
  assert.equal(
    pairOn(
      "title: 題\nevidence:\n  japan:\n    strength: 3\n",
      "title: 別の題\nevidence:\n  japan:\n    strength: 5\n"
    ),
    "    before: title: 題\n[evidence.japan]     strength: 3\n" +
      "    after:  title: 別の題\n[evidence.japan]     strength: 5"
  );
  // 同じ文字の行でも、属する項目が違えば別の行として出す
  assert.equal(
    pairOn(
      "eef:\n  strength: 4\njapan:\n  strength: 3\n",
      "eef:\n  strength: 3\njapan:\n  strength: 4\n"
    ),
    "    before: [eef]   strength: 4\n[japan]   strength: 3\n" +
      "    after:  [eef]   strength: 3\n[japan]   strength: 4"
  );
  // 行の順だけが変わった
  assert.equal(
    pairOn("a: 1\nb: 2\nc: 3\n", "b: 2\na: 1\nc: 3\n"),
    "    before: a: 1\n    after:  a: 1"
  );
  // 空行と行末の空白は、言葉で出す
  assert.equal(
    pairOn("a: 1\nb: 2\n", "a: 1 \n\n  \nb: 2\n"),
    "    before: a: 1\n" +
      "    after:  a: 1 (+1 trailing whitespace)\n(blank line)\n(blank line) (+2 trailing whitespace)"
  );
  assert.equal(
    pairOn("a: 1\r\n", "a: 1\n"),
    "    before: (no line differs)\n    after:  (no line differs)"
  );
});

test("断片の画面: 実データのどこから始まる断片でも、実在しない項目名を出さない", () => {
  const root = path.resolve(__dirname, "..", "..", "..", "src", "content");
  let labelled = 0;
  let owners = 0;
  for (const name of fs.readdirSync(path.join(root, "strategies"))) {
    const text = fs.readFileSync(path.join(root, "strategies", name), "utf8");
    const lines = extractFrontmatter(text).split("\n");
    // 全体を渡したときの項目名を、断片のときの答えとして使う
    const whole = withParents(lines.join("\n"));
    const parentsOfProtected = new Set(
      whole
        .filter(({ line }) => captureProtectedFields(line).size)
        .flatMap(({ parent }) => parent.split("."))
    );
    for (const [i, line] of lines.entries()) {
      // 保護キーの親の行から始まる断片では、次の行にその名前が付く
      const key = line.trim().replace(/:$/, "");
      if (parentsOfProtected.has(key)) {
        owners++;
        for (const start of [line, line.trim()])
          assert.equal(
            withParents([start, lines[i + 1]].join("\n"), true)[1].parent,
            key,
            `${name}:${i + 2}`
          );
      }
      // 行頭・字下げの途中・字下げの後ろ・キー名の途中から始める
      const at = line.search(/[^ ]/);
      for (const from of new Set([0, at >> 1, at, at + 2])) {
        const part = [line.slice(from), ...lines.slice(i + 1)].join("\n");
        for (const [j, { parent }] of withParents(part, true).entries()) {
          if (!parent) continue;
          labelled++;
          assert.ok(
            `.${whole[i + j].parent}`.endsWith(`.${parent}`),
            `${name}:${i + 2}+${j} from ${from}: ${parent}`
          );
        }
      }
    }
  }
  assert.ok(labelled >= 10_000, `項目名が ${labelled} 個しか無い`);
  assert.ok(owners >= 200, `保護キーの親の行が ${owners} 行しか無い`);
  const shown = (fragment) =>
    reasonOf(edit(PAGE, `${fragment}2無い`, `${fragment}5無い`)).match(
      /before: (.*)2無い\n/
    )[1];
  assert.equal(shown("eef:\n    strength: "), "[eef]     strength: ");
  assert.equal(
    shown("evidence:\n  japan:\n    strength: "),
    "[evidence.japan]     strength: "
  );
  assert.equal(
    shown("eef:\n    strength: 4\n  japan:\n    strength: "),
    "[japan]     strength: "
  );
  assert.equal(
    shown("strength: 4\n  japan:\n    strength: "),
    "[japan]     strength: "
  );
});

test("行の差分: 出さなかった行は前後で同じ並びで、出す行はいちばん少ない", () => {
  // 総当たりで求めた、共通部分列の最長の長さ
  const longest = (a, b) => {
    if (!a.length || !b.length) return 0;
    const [p, q] = [a.slice(1), b.slice(1)];
    return Math.max(
      longest(p, b),
      longest(a, q),
      a[0] === b[0] ? 1 + longest(p, q) : 0
    );
  };
  // lines から picked を同じ並びで抜いた残り
  const without = (lines, picked) => {
    const rest = lines.filter((x) => !picked.includes(x));
    assert.equal(rest.length, lines.length - picked.length);
    return rest.map((x) => x.parent + x.line);
  };
  let seed = 1;
  const pick = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const random = () =>
    Array.from({ length: pick(7) }, () => ({
      line: "abc"[pick(3)],
      parent: "xy"[pick(2)],
    }));
  for (let i = 0; i < 1000; i++) {
    const [a, b] = [random(), random()];
    const [removed, added] = changedLines(a, b);
    const rest = without(a, removed);
    assert.deepEqual(rest, without(b, added));
    const ids = (lines) => lines.map((x) => x.parent + x.line);
    assert.equal(rest.length, longest(ids(a), ids(b)));
    assert.deepEqual(
      removed,
      a.filter((x) => removed.includes(x)),
      "元の順に出す"
    );
    assert.deepEqual(
      added,
      b.filter((x) => added.includes(x)),
      "元の順に出す"
    );
  }
});

test("確かめられない大きい編集でも、画面を作る処理が 5 秒の timeout に掛からない", () => {
  const rows = (c, n = 24_000) => `${c}\n`.repeat(n);
  const started = process.hrtime.bigint();
  const reason = reasonOf(edit("無し", rows("a"), rows("b")));
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  assert.ok(ms < 1500, `${ms.toFixed(0)}ms`);
  // 差分を取らないときも、省略しない
  assert.equal(reason.match(/^(?: {4}after: {2})?b$/gm).length, 24_000);
  // 長くても、前後で同じ行は出さない
  assert.match(
    reasonOf(
      edit("無し", `${rows("a", 9000)}b\n${rows("a", 9000)}`, rows("a", 18_000))
    ),
    /\(edit 1 of 1\)\n {4}before: b\n {4}after: {2}∅\n\n/
  );
});

test("replace_all: 値の一部に当たれば確認し、当たらなければ黙る", () => {
  const all = { replace_all: true };
  assert.match(
    reasonOf(edit(PAGE, "5", "7", all)),
    /before: 5\n {4}after: {2}7/
  );
  assert.equal(fired(edit(PAGE, "文", "章", all)), false);
  // 最初の 1 か所は保護しない行、2 か所目が値
  assert.match(
    reasonOf(edit("---\ntitle: 5 分\ncost: 5\n---\n", "5", "7", all)),
    /cost:\n {4}before: 5\n {4}after: {2}7\n/
  );
});

test("当てられない Edit は、前後の文字列を出して確認する", () => {
  for (const [oldS, note] of [
    ["無い文字列", /not in the file as is/],
    ["strength", /matches 2 places/],
    ["", /old_string is empty/],
  ]) {
    const reason = reasonOf(edit(PAGE, oldS, "置き換え後"));
    assert.match(reason, /^\[frontmatter-immutable\] Cannot verify .+x\.md:\n/);
    assert.match(reason, note);
    assert.ok(reason.includes(`before: ${oldS || "∅"}\n`), oldS);
    assert.ok(reason.includes("after:  置き換え後\n"), oldS);
  }
});

test("new_string の `$&` などは置換パターンとして解釈しない", () => {
  assert.match(reasonOf(edit(PAGE, "a/01", "$&")), /example\.org\/\$&\n/);
  // 解釈すると元の文字列に戻り、変化が見えなくなる
  assert.match(
    reasonOf(edit(PAGE, "a/01", "$&", { replace_all: true })),
    /example\.org\/\$&\n/
  );
});

test("空の new_string: 直後の改行ごと消える当て方と、消えない当て方の両方で比べる", () => {
  // 改行も消えると、次の行の保護キーが前の行につながって無くなる
  const joined = "---\nkind: trial\nmonthsGained: 5\n---\n";
  assert.match(
    reasonOf(edit(joined, "trial", "")),
    /before: 5\n {4}after: {2}∅/
  );
  // 改行つきの箇所が別にあると、消えない当て方でしか値の変化が見えない
  const inline = "---\nsourceUrl: https://a.org/zb\n---\nz\n";
  assert.match(
    reasonOf(edit(inline, "z", "", { replace_all: true })),
    /after: {2}https:\/\/a\.org\/b\n/
  );
});

test("CRLF のファイルでも LF の old_string を当てて比べる", () => {
  const crlf = PAGE.replaceAll("\n", "\r\n");
  assert.match(
    reasonOf(edit(crlf, "5\nsource:", "6\nsource:")),
    /monthsGained/
  );
  assert.equal(fired(edit(crlf, "題\nsummary", "別の題\nsummary")), false);
  assert.equal(fired(write(crlf, PAGE)), false);
  assert.equal(fired(write(PAGE, crlf)), false);
  // old_string / new_string の側が CRLF でも同じに当たる
  assert.match(
    reasonOf(edit(PAGE, "5\r\nsource:", "6\r\nsource:")),
    /before: 5\n {4}after: {2}6\n/
  );
  assert.equal(
    fired(edit(PAGE, "5\r\nsource: eef", "5\r\nsource: japan")),
    false
  );
  assert.match(reasonOf(edit(PAGE, "無い\r\n行", "x")), /before: 無い\n行\n/);
});

test("frontmatter を編集の前か後に切り出せなければ確認する", () => {
  assert.match(
    reasonOf(edit("---\ntitle: a\n本文\n", "本文", "本文 2")),
    /not found: before the edit\n {4}before: 本文\n {4}after: {2}本文 2\n/
  );
  const lost = reasonOf(edit("---\ncost: 1\n---\n本文\n", "1\n---", "1"));
  assert.match(lost, /not found: after the edit/);
  // 切り出せないだけで値は変わっていないので、値の変化としては出さない
  assert.doesNotMatch(lost, /Protected fields changed/);
  assert.doesNotMatch(
    reasonOf(edit("---\ncost: 1\n本文\n", "本文", "本文 2")),
    /Protected fields changed/
  );
  // 字下げした `---` は区切りではない
  assert.match(
    reasonOf(edit("---\nnote: |\n  a\n  ---\n  b\ncost: 1\n---\n", "1", "2")),
    /cost:\n {4}before: 1\n {4}after: {2}2\n/
  );
  assert.match(
    reasonOf(write(PAGE, PAGE.replace('0.67"\n---\n', '0.67"\n'))),
    /not found: after the edit/
  );
});

test("途中に区切りを足して、後ろの保護キーが外れる編集で確認する", () => {
  assert.match(
    reasonOf(edit(PAGE, "source: eef\n", "source: eef\n---\n")),
    /sourceUrl:\n {4}before: https:\/\/example\.org\/a\/01\n {4}after: {2}∅/
  );
});

test("Edit での新規作成は足した値を確認し、現物が無い・読めないときも確認する", () => {
  const on = (rel, old_string, new_string) =>
    run({
      cwd: TMP,
      tool_name: "Edit",
      tool_input: {
        file_path: `${rel}/src/content/strategies/new.md`,
        old_string,
        new_string,
      },
    });
  const created = reasonOf(on("none", "", "---\ncost: 2\n---\n"));
  assert.match(created, /cost:\n {4}before: ∅\n {4}after: {2}2\n/);
  assert.doesNotMatch(created, /Cannot verify/);
  assert.equal(fired(on("none", "", "---\ntitle: a\n---\n")), false);
  assert.match(
    reasonOf(on("none", "", '---\n"cost": 2\n---\n')),
    /does not read: "cost": 2\n {4}before: ∅\n {4}after: {2}"cost": 2\n/
  );
  assert.match(reasonOf(on("none", "a", "b")), /unreadable: ENOENT/);
  fs.mkdirSync(path.join(TMP, "dir/src/content/strategies/new.md"), {
    recursive: true,
  });
  assert.match(
    reasonOf(on("dir", "a", "b")),
    /unreadable: EISDIR\n {4}before: a\n {4}after: {2}b\n/
  );
});

test("MultiEdit: 前の編集の結果に順に当て、全部当てた後で比べる", () => {
  // 2 件目は、1 件目を当てた後の文字列にしか当たらない
  assert.match(
    reasonOf(
      multi(
        PAGE,
        ["題\n", "仮の題\n"],
        [
          "仮の題\nsummary: 要約\nmonthsGained: 5",
          "題\nsummary: 要約\nmonthsGained: 8",
        ]
      )
    ),
    /before: 5\n {4}after: {2}8/
  );
  const failed = reasonOf(multi(PAGE, ["題", "別の題"], ["無い", "x"]));
  assert.match(failed, /not in the file as is \(edit 2 of 2\)/);
  assert.match(failed, /before: 題\n {4}after: {2}別の題\n {4}before: 無い\n/);
  assert.equal(
    fired(multi(PAGE, ["a/01", "a/09"], ["a/09", "a/01"])),
    false,
    "元に戻る編集は値を変えない"
  );
  // 2 つの値の入れ替え
  assert.equal(
    fired(
      multi(
        PAGE,
        ["strength: 4", "strength: X"],
        ["strength: 3", "strength: 4"],
        ["strength: X", "strength: 3"]
      )
    ),
    true
  );
});

test("MultiEdit: Edit で確認が出る編集は、無関係な編集と一緒に渡しても確認が出る", () => {
  const both = (text, old_string, new_string, extra = {}) => {
    const e = { old_string, new_string, ...extra };
    const alone = toolOn("MultiEdit", text, { edits: [e] });
    const paired = toolOn("MultiEdit", text, {
      edits: [e, { old_string: "末尾", new_string: "末尾。" }],
    });
    return [edit(text, old_string, new_string, extra), alone, paired];
  };
  const page = (fm) => `---\n${fm}\n---\n\n末尾\n`;
  for (const [name, note, ...args] of [
    ["値", /cost:/, page("cost: 1"), "1", "2"],
    ["改行ごと消える", /cost:/, page("kind: trial\ncost: 5"), "trial", ""],
    [
      "改行ごとは消えない",
      /a\.org\/b\n/,
      `${page("sourceUrl: https://a.org/zb")}z\n`,
      "z",
      "",
      { replace_all: true },
    ],
    ["複数に一致", /matches 2 places/, page("title: 甲\nnote: 甲"), "甲", "乙"],
    ["空の old_string", /old_string is empty/, page("title: 甲"), "", "乙"],
    ["読めない形", /does not read/, page('title: 甲\n"cost": 1'), "甲", "乙"],
    ["区切りが無い", /block not found/, "---\ntitle: 甲\n末尾\n", "甲", "乙"],
  ])
    for (const [i, out] of both(...args).entries())
      assert.match(reasonOf(out), note, `${name} ${i}`);

  for (const out of both(page("title: 甲"), "甲", "乙"))
    assert.equal(fired(out), false);

  const on = (rel, edits) =>
    run({
      cwd: TMP,
      tool_name: "MultiEdit",
      tool_input: { file_path: `${rel}/src/content/strategies/m.md`, edits },
    });
  const created = [
    { old_string: "", new_string: page("cost: 2") },
    { old_string: "末尾", new_string: "末尾。" },
  ];
  assert.match(reasonOf(on("none", created)), /cost:\n {4}before: ∅/);
  fs.mkdirSync(path.join(TMP, "mdir/src/content/strategies/m.md"), {
    recursive: true,
  });
  assert.match(reasonOf(on("mdir", created)), /unreadable: EISDIR/);
});

// 値を読み切れない書き方。実データには無い(2026-12-28 の時点)
const UNREADABLE = {
  次の行へ続く値: "authors: A\n  & B",
  空行を挟んで続く値: "authors: A\n\n  B",
  複数行の文字列: "authors: |\n  A\n  B",
  行をまたぐ引用符: 'authors: "A\n  B"',
  引用符つきのキー: '"monthsGained": 5',
  コロンの前の空白: "monthsGained : 5",
  コロンの後ろに空白が無い: "monthsGained:5",
  フロー形式: "eef: { monthsGained: 5, strength: 4 }",
  エイリアス: "monthsGained: *m",
  タグ: "sampleSize: !!str 5",
  値の後ろのコメント: "authors: A # B",
  引用符の後ろのコメント: 'authors: "A" # B',
  閉じていない引用符: 'authors: A "B"',
  引用符の中のエスケープ: 'authors: "A \\"B\\""',
  単引用符の中の単引用符: "authors: 'A ''B'' C'",
  行の区切り文字: "authors: A\u2028B",
  空白の無いフロー形式: "eef: {monthsGained: 5}",
  単引用符つきのキー: "'monthsGained': 5",
  文字コードのエスケープ: 'cost: "\\u0037"',
  途中から始まる単引用符: "authors: A 'B'",
  // 値は読めるが、文章やコメントを見分けないので確認が出る
  文章の中のキー名: 'note: "教材費(cost: 低い)"',
  深く字下げしたコメント: "cost: 1\n  # 注",
};

test("どの保護キーも、読み切れない形なら見つける", () => {
  for (const key of EXPECTED_PROTECTED_KEYS)
    assert.deepEqual(unreadableLines(`"${key}": 1`), [`"${key}": 1`]);
});

test("値を読み切れない書き方があれば、frontmatter が変わる編集で確認する", () => {
  let tried = 0;
  for (const [form, lines] of Object.entries(UNREADABLE)) {
    const text = `---\ntitle: 題\n${lines}\n---\n\n本文\n`;
    const reason = reasonOf(edit(text, "題", "別の題"));
    assert.match(reason, /in a form this guard does not read: /, form);
    assert.ok(
      reason.includes("before: title: 題\n    after:  title: 別の題\n"),
      form
    );
    assert.equal(fired(edit(text, "本文", "本文 2")), false, form);
    // frontmatter の先頭の行にあっても同じ
    assert.match(
      reasonOf(edit(`---\n${lines}\ntitle: 題\n---\n`, "題", "別の題")),
      /in a form this guard does not read: /,
      form
    );
    // 編集でその形が無くなるとき・初めてその形になるときも確認する
    assert.match(
      reasonOf(edit(text, `題\n${lines}\n`, "題\n")),
      /in a form this guard does not read: /,
      form
    );
    assert.match(
      reasonOf(edit("---\ntitle: 題\n---\n", "題\n", `題\n${lines}\n`)),
      /in a form this guard does not read: /,
      form
    );
    tried++;
  }
  assert.equal(tried, 22);
});

test("YAML で別の意味を持つ記号で始まる値は、読めない形とみなす", () => {
  for (const c of "|>&*!{}[]#%@`,?")
    assert.deepEqual(unreadableLines(`cost: ${c}5`), [`cost: ${c}5`]);
});

test("1 行で読み切れる書き方は、読めない形とみなさない", () => {
  for (const fm of [
    'authors: "A & B # C"\ntitle: x',
    "authors: 'A \"B\" C'",
    "sourceUrl: https://a.example/x#y?z=1",
    "monthsGained: -2\ncost: 1",
    "monthsGained:\ncost: 1",
    "authors:  A \t",
    "- year: 2019\n  title: x",
    "eef:\n  strength: 4\n\njapan:\n  strength: 3",
    "# monthsGained : 5",
    "monthsUnmeasured: true",
  ])
    assert.deepEqual(unreadableLines(fm), [], fm);
});

test("読めない形を探す処理も、長い空白で線形にとどまる", () => {
  const pad = " ".repeat(32 * 1024);
  for (const fm of [
    pad,
    `url${pad}x`,
    `${pad}x url: 5`,
    `url: a${pad}b`,
    `url: "a${pad}`,
    `url: a\n${"\n".repeat(32 * 1024)}`,
    "url: a\n".repeat(5000),
  ]) {
    const started = process.hrtime.bigint();
    unreadableLines(fm);
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    assert.ok(
      ms < 500,
      `${JSON.stringify(fm.slice(0, 8))}: ${ms.toFixed(0)}ms`
    );
  }
});

test("CLI: 比べ終わらない入力でも、時間切れやメモリ不足で確認が消えない", async () => {
  const e = (old_string, new_string, extra) => ({
    old_string,
    new_string,
    ...extra,
  });
  const gaps = (n) => "\n".repeat(n);
  const fenced = `\n---${" ".repeat(500)}x`.repeat(48);
  const under = (name, line, n) =>
    `---\n${name}:\n${`  ${line}\n`.repeat(n)}z: 1\n---\n`;
  const long = "あ".repeat(21_000);
  // 時間切れを見る入力は、打ち切りの 3 秒より十分に長く掛かる大きさにする(速い機体で比べ
  // 終わると、ガードが正しくても赤になる)
  const cases = [
    [
      "frontmatter の切り出しが終わらない",
      `---${gaps(50_000)}cost: 1${fenced}\n`,
      "Edit",
      e("cost: 1", "cost: 2"),
    ],
    [
      "行の差分が終わらない",
      `---\ncost : 1\n${"あ".repeat(120_000)}:\n a:\n${"  b\n".repeat(980)}cost : 1\n---\n`,
      "Edit",
      e("cost : 1", "cost : 2", { replace_all: true }),
    ],
    [
      "画面が大きくなりすぎる",
      under("k".repeat(21_000), "url: a", 3100),
      "Edit",
      e("k:\n  url: a", "k:\n  url: b"),
    ],
    [
      "画面を作るメモリが足りない",
      under(long, "url:a", 3500),
      "Write",
      { content: under(long, "url:b", 3500) },
    ],
    [
      "倍々に増える",
      "---\ntitle: q\n---\n",
      "MultiEdit",
      { edits: Array(40).fill(e("q", "qq", { replace_all: true })) },
    ],
    [
      "比べる処理が例外で落ちる",
      `---\ntitle: ${"q".repeat(30_000)}\n---\n`,
      "Edit",
      e("q", "q".repeat(20_000), { replace_all: true }),
      /\(exit 1\)/,
    ],
  ];
  const cli = (input) =>
    new Promise((resolve) => {
      const child = spawn(process.execPath, [HOOK], {
        stdio: ["pipe", "pipe", "ignore"],
      });
      const started = Date.now();
      let stdout = "";
      child.stdout.on("data", (c) => (stdout += c));
      child.on("close", (status) =>
        resolve({ status, stdout, ms: Date.now() - started })
      );
      child.stdin.end(JSON.stringify(input));
    });
  await Promise.all(
    cases.map(async ([name, text, tool_name, tool_input, why = /\(\w+\)/]) => {
      const res = await cli(
        seeded(text, {
          tool_name,
          tool_input: { file_path: STRATEGY, ...tool_input },
        })
      );
      assert.equal(res.status, 0, name);
      assert.match(reasonOf(res), /the check did not finish \(/, name);
      assert.match(reasonOf(res), why, name);
      // settings.json の `timeout: 5`(秒)を超えると、確認を出す前に hook ごと止められる
      assert.ok(res.ms < 5000, `${name}: ${res.ms}ms`);
    })
  );
});

test("CLI: 打ち切りは、hook の起動が遅れた分だけ早める", () => {
  // 起動から 1 秒で打ち切る写しを、1.5 秒遅らせる。残り時間が無いので、すぐ終わる比べ方でも必ず
  // 打ち切られる。遅れを数えなければ、比べ終わって値が出る。経過した時間は見ない
  const late = hookCopy(
    "late",
    ["CHECK_DEADLINE_MS = 4300", "CHECK_DEADLINE_MS = 1000"],
    [
      "if (require.main === module) {",
      `if (require.main === module) {
  if (process.argv[2] !== "--check")
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500);`,
    ]
  );
  const res = runHook(
    late,
    editOn(STRATEGY, "monthsGained: 5", "monthsGained: 9")
  );
  assert.equal(res.status, 0);
  assert.match(reasonOf(res), /did not finish \(ETIMEDOUT\)/);
});

test("CLI: 比べる処理に渡す時間は、起動から 4.3 秒までの残りで、3 秒を超えない", () => {
  // 時計を止め、子を起こす代わりに、渡された打ち切りの時間を出す写し
  for (const [ms, want] of [
    [0, "3000"],
    [2300, "2000"],
    [4400, "1"],
  ]) {
    const hook = hookCopy(`left${ms}`, [
      '"use strict";',
      `"use strict";
performance.now = () => ${ms};
require("node:child_process").spawnSync = (_cmd, _args, { timeout }) => ({ status: 0, stdout: String(timeout), stderr: "" });`,
    ]);
    const res = runHook(
      hook,
      editOn(STRATEGY, "monthsGained: 5", "monthsGained: 9")
    );
    assert.equal(res.stdout, want);
  }
});

// 子が自分で止まる時間を 0.6 秒に縮めた写し
const quickHook = () =>
  hookCopy("quick", ["CHECK_TIMEOUT_MS = 3000", "CHECK_TIMEOUT_MS = 100"]);

test("CLI: 比べる処理は、打ち切る親がいなくても自分で止まる", () => {
  const input = seeded(`---${"\n".repeat(200_000)}cost: 1\n`, {
    tool_name: "Edit",
    tool_input: {
      file_path: STRATEGY,
      old_string: "cost: 1",
      new_string: "cost: 2",
    },
  });
  const res = spawnSync(process.execPath, [quickHook(), "--check"], {
    input: JSON.stringify(input),
    timeout: 30_000,
  });
  assert.equal(res.error, undefined);
  assert.equal(res.signal, "SIGKILL");
  // 比べ終わってから止まったのなら、結果が出ている
  assert.equal(String(res.stdout), "");
});

test("CLI: 子が自分で止まる時間は、入力を待つ hook には掛からない", async () => {
  const hook = spawn(process.execPath, [quickHook()], {
    stdio: ["pipe", "ignore", "ignore"],
  });
  const exited = new Promise((resolve) =>
    hook.on("exit", (status, signal) => resolve({ status, signal }))
  );
  // hook は、子なら自分を止めている時間が過ぎてから届いた入力も読む
  await new Promise((resolve) => setTimeout(resolve, 1500));
  hook.stdin.on("error", () => {});
  hook.stdin.end("{}");
  assert.deepEqual(await exited, { status: 0, signal: null });
});

test("CLI: 本文が大きくても、小さな Edit は変わった値を出す", () => {
  const input = seeded(`---\ncost: 1\n---\n${"本文\n".repeat(20_000)}`, {
    tool_name: "Edit",
    tool_input: { file_path: STRATEGY, old_string: "1", new_string: "2" },
  });
  assert.match(
    reasonOf(runCli(JSON.stringify(input))),
    /cost:\n {4}before: 1\n {4}after: {2}2\n/
  );
  // パイプの 1 回分を超える日本語の値も、受け渡しの途中で壊れない
  const [before, after] = ["山田・", "田中・"].map((s) => s.repeat(20_000));
  const long = seeded(`---\nauthors: ${before}\n---\n`, {
    tool_name: "Edit",
    tool_input: { file_path: STRATEGY, old_string: before, new_string: after },
  });
  assert.ok(
    reasonOf(runCli(JSON.stringify(long))).includes(
      `authors:\n    before: ${before}\n    after:  ${after}\n`
    )
  );
});

test("settings.json が PreToolUse の Edit / Write / MultiEdit にこのガードを配線している", () => {
  // 配線が消えるとガード全体が黙って無効になるが、他のどのテストも赤にならない
  const settings = JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", "..", "settings.json"), "utf8")
  );
  const wired = (settings.hooks?.PreToolUse ?? []).some(
    (group) =>
      ["Edit", "Write", "MultiEdit"].every((tool) =>
        String(group.matcher ?? "")
          .split("|")
          .includes(tool)
      ) &&
      (group.hooks ?? []).some(
        (h) =>
          h.type === "command" &&
          h.timeout === 5 &&
          h.async !== true &&
          h.command ===
            'node "$CLAUDE_PROJECT_DIR"/.claude/hooks/pre-edit-frontmatter-immutable.cjs'
      )
  );
  assert.ok(wired);
  // 比べる処理を打ち切ってから確認を出すまでに、2 つのプロセスの起動の分を残す
  assert.ok(CHECK_TIMEOUT_MS <= 3000);
  assert.ok(CHECK_DEADLINE_MS <= 4300);
  // 全フックを止める設定があると、配線が残っていても何も走らない
  assert.notEqual(settings.disableAllHooks, true);
});
