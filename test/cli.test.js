const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");

function setup(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "clonecheck-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
  const run = (args = [], file = "cli.js", extra = {}) =>
    spawnSync(
      process.execPath,
      [path.resolve(__dirname, "..", file), ...args],
      { cwd, encoding: "utf8", env: { ...process.env, ...extra } },
    );
  git("init", "-q");
  fs.writeFileSync(path.join(cwd, "ok.txt"), "ok");
  git("add", "ok.txt");
  function commit() {
    git(
      "-c",
      "user.email=test@example.org",
      "-c",
      "user.name=CloneCheck test",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-qm",
      "fixture",
    );
  }
  function stageConflict() {
    const blob = git("hash-object", "ok.txt").trim();
    git(
      "-c",
      "core.ignorecase=false",
      "update-index",
      "--add",
      "--cacheinfo",
      "100644," + blob + ",OK.txt",
    );
  }
  return { cwd, run, commit, stageConflict };
}
test("HEAD and index are independent, including on a case-insensitive filesystem", (t) => {
  const { run, commit, stageConflict } = setup(t);
  commit();
  stageConflict();
  assert.equal(run().status, 0);
  const result = run(["--staged", "--json"]);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(JSON.parse(result.stdout).issues[0].suggestion, "ok-2.txt");
  assert.match(run(["--staged"]).stdout, /Suggested name: "ok-2.txt"/);
  assert.deepEqual(JSON.parse(result.stdout).issues[0].rules, [
    "case-conflict",
  ]);
  commit();
  assert.equal(run().status, 1);
});
test("missing HEAD and bad arguments exit with 2", (t) => {
  const { run } = setup(t);
  assert.equal(run().status, 2);
  assert.equal(run(["--bogus"]).status, 2);
  assert.equal(run(["--help"]).status, 0);
  assert.equal(run(["--staged"]).status, 0);
});
test("action writes runner outputs and fails on a case conflict", (t) => {
  const { cwd, run, stageConflict, commit } = setup(t);
  stageConflict();
  commit();
  const output = path.join(cwd, "outputs"),
    summary = path.join(cwd, "summary");
  const result = run([], "action.js", {
    GITHUB_OUTPUT: output,
    GITHUB_STEP_SUMMARY: summary,
  });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /::error title=CloneCheck::/);
  assert.equal(fs.readFileSync(output, "utf8"), "findings=1\npaths=2\n");
  assert.match(fs.readFileSync(summary, "utf8"), /across 2 paths/);
});
