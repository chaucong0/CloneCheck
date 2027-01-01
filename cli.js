#!/usr/bin/env node
"use strict";
const { execFileSync } = require("node:child_process");
const { appendFileSync } = require("node:fs");
const { scan, visible } = require("./docs/scan.js");

function inspectGit(staged) {
  const args = staged
    ? ["ls-files", "--cached", "--full-name", "-z", "--", ":/"]
    : ["ls-tree", "-r", "-t", "--full-tree", "-z", "--name-only", "HEAD"];
  const bytes = execFileSync("git", args, {
    maxBuffer: 128 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
  // Refuse to silently replace invalid filename bytes with a replacement character.
  const paths = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
    .decode(bytes)
    .split("\0")
    .filter(Boolean);
  return scan(paths);
}

function describe(issue) {
  return (
    visible(JSON.stringify(issue.path)) +
    " — " +
    issue.reason +
    " Suggested name: " +
    JSON.stringify(issue.suggestion)
  );
}

function actionReport({ count, issues }) {
  const escape = (text) =>
    text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
  for (const issue of issues.slice(0, 10)) {
    console.log("::error title=CloneCheck::" + escape(describe(issue)));
  }
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      "findings=" + issues.length + "\npaths=" + count + "\n",
    );
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      "### CloneCheck\n\n" +
        issues.length +
        " potential Windows checkout problems across " +
        count +
        " paths.\n",
    );
}

function main(args) {
  if (args.includes("--help")) {
    console.log(
      "Usage: node cli.js [--staged] [--json]\nChecks HEAD by default. Use --staged to inspect the entire Git index.\nExit codes: 0 clean, 1 findings, 2 scan error.",
    );
    return 0;
  }
  if (
    args.some((a) => !["--staged", "--json", "--action"].includes(a)) ||
    (args.includes("--action") && args.includes("--json"))
  ) {
    throw Error("Invalid options. Run with --help.");
  }
  const result = inspectGit(args.includes("--staged"));
  if (args.includes("--json")) console.log(JSON.stringify(result));
  else {
    if (args.includes("--action")) actionReport(result);
    for (const issue of result.issues.slice(0, 100)) {
      console.log("  " + describe(issue));
    }
    if (result.issues.length > 100)
      console.log("Showing the first 100 paths. Use --json for the full list.");
    console.log(
      result.issues.length +
        " potential Windows checkout problems across " +
        result.count +
        " paths.",
    );
  }
  return result.issues.length ? 1 : 0;
}
try {
  process.exitCode = main(process.argv.slice(2));
} catch (err) {
  const message =
    err.code === "ENOENT"
      ? "Install Git and make sure it is on PATH."
      : err.stderr?.length
        ? err.stderr.toString().trim()
        : err.message;
  console.error("CloneCheck failed: " + visible(message));
  process.exitCode = 2;
}
