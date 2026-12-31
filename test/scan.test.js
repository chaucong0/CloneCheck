const { test } = require("node:test");
const assert = require("node:assert/strict");
const { scan, parseRepo, visible } = require("../docs/scan.js");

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
