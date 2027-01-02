const { test } = require("node:test");
const assert = require("node:assert/strict");
const { scan, parseRepo, visible } = require("../docs/scan.js");

test("wildcard guidance applies only to the offending component", () => {
  const { issues } = scan(["zeebe-*.ndjson", "dir?/report:2026.csv"]);
  assert.equal(issues.length, 3);
  for (const issue of issues.slice(0, 2)) {
    assert.match(issue.reason, /update references to the old name/);
    assert.match(issue.reason, /Keep intentional wildcards in file contents/);
    assert.match(issue.reason, /Avoid a global replacement/);
  }
  assert.doesNotMatch(issues[2].reason, /wildcards/);
  assert.equal(issues[0].suggestion, "zeebe-all.ndjson");
});

test("suggests names for each component, preserving ordinary extensions", () => {
  const result = scan([
    "aux./report:2026.csv",
    "zeebe-*.ndjson",
    "PRN.tar.gz",
    "draft. ",
    "a",
    "A",
  ]);
  assert.deepEqual(
    result.issues.map((i) => i.suggestion),
    [
      "_aux",
      "report-2026.csv",
      "zeebe-all.ndjson",
      "_PRN.tar.gz",
      "draft",
      "A-2",
    ],
  );
});

test("reserves later siblings, implicit folders and other proposals in each directory", () => {
  const result = scan([
    "x/a:b.csv",
    "x/a?b.csv",
    "x/A-B.CSV",
    "x/a-b-2.csv/file",
    "y/a:b.csv",
  ]);
  assert.deepEqual(
    result.issues.map((i) => i.suggestion),
    ["a-b-3.csv", "a-b-4.csv", "a-b.csv"],
  );
});

test("long conflicting names retain extensions without broken surrogate pairs", () => {
  const names = ["x", "y"].map((c) => "😀".repeat(130) + c + ".txt");
  const fixes = scan(names).issues.map((i) => i.suggestion);
  for (const fix of fixes) {
    assert.ok(fix.length <= 255 && fix.isWellFormed());
    assert.ok(fix.endsWith(".txt"));
  }
  assert.equal(scan(fixes).issues.length, 0);
});

test("empty, reserved and control-heavy names have usable suggestions", () => {
  const names = [
    "...",
    ".git.",
    "git~1 ",
    "CON .txt.",
    "LPT².",
    "a\nb\u202e?",
    ".env.",
  ];
  const fixes = scan(names).issues.map((i) => i.suggestion);
  assert.equal(fixes.length, names.length);
  for (const fix of fixes) {
    assert.ok(fix && !/^(\.git|git~1)$/i.test(fix));
    assert.equal(visible(fix), fix);
  }
  assert.equal(scan(fixes).issues.length, 0);
});

test("ordinary names, dotted files, non-Latin text and non-reserved numbers", () => {
  assert.deepEqual(
    scan([
      "a/.gitignore",
      "a/conifer",
      "LPT10",
      "COM0",
      "é",
      "資料",
      "a/b c",
      "a/b c",
    ]),
    { count: 8, issues: [] },
  );
});
test("all disallowed characters and ASCII control characters", () => {
  for (const c of [
    ...'<>:"\\|?*',
    ...Array.from({ length: 32 }, (_, i) => String.fromCharCode(i)),
  ]) {
    assert.deepEqual(scan(["ab" + c + "cd"]).issues[0].rules, [
      "invalid-character",
    ]);
  }
});
test("reserved names include extensions and superscript digits", () => {
  for (const name of [
    "CON",
    "AUX.txt",
    "prn .pdf",
    "NuL.js",
    "com1",
    "LPT².tar.gz",
    "COM³",
    "LPT9",
  ]) {
    assert.deepEqual(scan([name]).issues[0].rules, ["reserved-name"]);
  }
});
test("a bad parent appears once even if there are many children", () => {
  const r = scan(["dir./a", "dir./b", "dir.", "sub/aux/file", "sub/aux/file"]);
  assert.equal(r.count, 6);
  assert.deepEqual(
    r.issues.map((i) => i.path),
    ["dir.", "sub/aux"],
  );
});
test("case conflicts include implicit directories", () => {
  const r = scan(["Doc/one.md", "doc/two.md", "foo", "FOO", "foo"]);
  assert.deepEqual(
    r.issues.map((i) => i.path),
    ["doc", "FOO"],
  );
  assert.match(r.issues[0].reason, /"Doc"/);
});
test("several violations are grouped per path", () => {
  assert.deepEqual(scan(["aux."]).issues[0].rules, [
    "reserved-name",
    "trailing-character",
  ]);
  assert.deepEqual(scan(["ok "]).issues[0].rules, ["trailing-character"]);
});
test("length is measured in UTF-16 code units", () => {
  assert.equal(scan(["a".repeat(255)]).issues.length, 0);
  assert.deepEqual(scan(["😀".repeat(128)]).issues[0].rules, [
    "long-component",
  ]);
});
test("invisible terminal controls are escaped", () => {
  assert.equal(visible("a\nb\u001b\u202e"), "a\\u000ab\\u001b\\u202e");
});
test("accepts public GitHub URLs and short paths", () => {
  for (const s of [
    "user/repo",
    "https://github.com/user/repo.git",
    "github.com/user/repo/",
    " https://www.github.com/user/repo ",
  ])
    assert.equal(parseRepo(s), "user/repo");
});
test("rejects unrelated domains, credentials, traversal and non-root URLs", () => {
  for (const s of [
    "github.com.evil/a/b",
    "https://u:p@github.com/user/repo",
    "user/..",
    "user/repo/tree/main",
    "../x",
    "a/b?x",
  ])
    assert.throws(() => parseRepo(s));
});
