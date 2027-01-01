"use strict";
const $ = (id) => document.getElementById(id);
const sample = "openMF/mifos-gazelle";
const testRevision = "700ce2b6e0e0585b2b739e812e1d8279e6daf381";
const { scan, visible, blocked, parseRepo } = CloneCheck;
function element(tag, txt, cls = "") {
  const e = document.createElement(tag);
  e.textContent = txt;
  e.className = cls;
  return e;
}
function offerFeedback(total, partial, test) {
  $("reply").hidden = true;
  $("response").value = "";
  $("choices").replaceChildren();
  $("question").textContent = partial
    ? "Was it clear which results you could trust?"
    : total
      ? "Could you tell what to rename?"
      : "Was the result clear?";
  const answers = partial
    ? ["The limits were clear", "I needed more detail", "I was unsure"]
    : total
      ? [
          "I knew what to rename",
          "I needed an example",
          "I think a flag is wrong",
        ]
      : ["The result was clear", "I expected a warning", "I was unsure"];
  for (const answer of answers) {
    const button = element("button", answer);
    button.setAttribute("aria-pressed", "false");
    button.onclick = () => {
      for (const choice of $("choices").children)
        choice.setAttribute("aria-pressed", String(choice === button));
      const kind = test ? "Sample " + testRevision.slice(0, 7) : "Public repo";
      $("response").value =
        kind +
        " · " +
        (partial ? "partial scan, " : "") +
        total +
        (total === 1 ? " path flagged" : " paths flagged") +
        " · " +
        answer +
        ".";
      $("copy-response").textContent = "Copy reply";
      $("reply").hidden = false;
    };
    $("choices").append(button);
  }
}
$("copy-response").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("response").value);
    $("copy-response").textContent = "Copied ✓";
  } catch {
    $("response").select();
    $("copy-response").textContent = "Copy selected text";
  }
};
$("response").oninput = () => {
  $("copy-response").textContent = "Copy reply";
};
function render(repo, sha, count, issues, partial, demo = false, test = false) {
  $("results").hidden = false;
  $("draft").hidden = true;
  $("mode").textContent =
    (demo
      ? "SAVED EXAMPLE"
      : partial
        ? "PARTIAL SCAN"
        : test
          ? "TEST SCAN"
          : "LIVE SCAN") +
    "  /  " +
    count.toLocaleString() +
    " PATHS";
  $("title").textContent = issues.length
    ? issues.length +
      " potential checkout " +
      (issues.length === 1 ? "problem" : "problems")
    : partial
      ? "No issues in the partial results"
      : "No common filename issues found";
  const link = element("a", repo + " @ " + sha.slice(0, 7));
  link.href = "https://github.com/" + repo + "/tree/" + sha;
  link.target = "_blank";
  link.rel = "noopener";
  $("repo").replaceChildren(link);
  $("list").replaceChildren();
  issues.slice(0, 100).forEach(({ path, reason, suggestion }, i) => {
    const row = element("div", "", "item"),
      body = element("div", ""),
      code = element("code", "");
    for (const part of path.split(/([<>:"\\|?*\x00-\x1f])/g))
      code.append(
        blocked.test(part)
          ? element("mark", JSON.stringify(part).slice(1, -1))
          : document.createTextNode(visible(part)),
      );
    const fix = element("div", "", "suggestion");
    const copy = element("button", "Copy name");
    copy.type = "button";
    copy.setAttribute("aria-label", "Copy name: " + suggestion);
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(suggestion);
        copy.textContent = "Copied ✓";
      } catch {
        window.prompt("Copy the suggested name", suggestion);
      }
    };
    fix.append(
      element("span", "Suggested name"),
      element("code", suggestion),
      copy,
    );
    body.append(code, element("p", reason), fix);
    row.append(element("span", String(i + 1).padStart(2, "0"), "num"), body);
    $("list").append(row);
  });
  const caveat =
    (partial
      ? "GitHub returned only part of the tree. Suggestions may conflict with unlisted names. "
      : "") +
    (issues.length > 100
      ? "Only the first 100 findings are shown and copied. "
      : "");
  $("note").textContent =
    caveat +
    (demo
      ? "Saved example from a public repository. Run the example scan above to check its latest revision."
      : test
        ? "This test checks a fixed revision. Please share feedback with CloneCheck and leave the example project’s issue tracker clear."
        : issues.length
          ? "Review these findings and check for existing issues before sharing."
          : "This check cannot guarantee a successful checkout.");
  $("save").hidden = demo;
  $("feedback").hidden = demo;
  if (!demo) offerFeedback(issues.length, partial, test);
  $("followup").hidden = demo;
  $("share").textContent = test ? "Copy test link" : "Copy link to rerun scan";
  $("share").onclick = async () => {
    const link =
      "https://chaucong0.github.io/CloneCheck/" +
      (test ? "#test" : "#repo=" + repo);
    try {
      await navigator.clipboard.writeText(link);
      $("share").textContent = "Link copied ✓";
    } catch {
      window.prompt("Copy the link to check the latest default branch", link);
    }
  };
  $("save").onclick = () => {
    const report = JSON.stringify(
      { repo, sha, partial, count, issues },
      null,
      2,
    );
    const url = URL.createObjectURL(
      new Blob([report], { type: "application/json" }),
    );
    const a = element("a", "");
    a.href = url;
    a.download = repo.replace("/", "-") + "-clonecheck.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  $("copy").hidden = test || !issues.length;
  $("copy").textContent = "Copy issue draft";
  const details = issues
    .slice(0, 100)
    .map(
      (x) =>
        visible(JSON.stringify(x.path)) +
        "\n" +
        x.reason +
        "\nSuggested name: " +
        JSON.stringify(x.suggestion),
    )
    .join("\n\n")
    .replace(/~/g, "\\u007e");
  $("draft").value =
    "Possible Windows checkout problems in " +
    repo +
    "\n\nAt revision " +
    sha +
    ", these names may prevent a normal checkout on Windows. Could we review them and update affected references if needed?\n\n~~~text\n" +
    details +
    "\n~~~\n\n" +
    caveat +
    "Based on a filename scan only. No checkout was attempted.";
}
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("draft").value);
    $("copy").textContent = "Draft copied ✓";
  } catch {
    $("draft").hidden = false;
    $("draft").select();
    $("copy").textContent = "Select and copy below";
  }
};
// Native disabled controls lose keyboard focus during an asynchronous scan.
let scanning = false;
function setScanning(active) {
  scanning = active;
  $("url").readOnly = active;
  for (const id of ["scan", "example", "try-test"])
    $(id).setAttribute("aria-disabled", String(active));
}
$("example").onclick = () => {
  if (scanning) return;
  $("url").value = "https://github.com/" + sample;
  $("form").requestSubmit();
};
$("form").onsubmit = async (e) => {
  e.preventDefault();
  await runScan(false);
};
function completionMessage(count, partial, test) {
  const prefix = partial
    ? "Partial scan complete. "
    : test
      ? "Test scan complete. "
      : "Scan complete. ";
  const result = count
    ? count +
      " potential checkout " +
      (count === 1 ? "problem" : "problems") +
      (partial ? " in the partial results." : ".")
    : partial
      ? "No issues in the partial results."
      : "No common filename issues found.";
  return prefix + result;
}
async function runScan(test) {
  if (scanning) return;
  $("results").hidden = true;
  $("draft").hidden = true;
  setScanning(true);
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 30000);
  try {
    const repo = test ? sample : parseRepo($("url").value);
    if (location.protocol === "https:" && location.hash && !test)
      history.replaceState(
        null,
        "",
        location.pathname + location.search + "#repo=" + repo,
      );
    $("status").textContent = test
      ? "Checking the test revision…"
      : "Reading the default branch of " + repo + "…";
    const response = await fetch(
      "https://api.github.com/repos/" +
        repo +
        "/git/trees/" +
        (test ? testRevision : "HEAD") +
        "?recursive=1",
      { signal: controller.signal, credentials: "omit", cache: "no-store" },
    );
    if (response.status === 404)
      throw Error(
        "Repository not found. Check the spelling and confirm it is public.",
      );
    if ([403, 429].includes(response.status))
      throw Error(
        "GitHub declined the request. Its public API may be rate limited. Try again later.",
      );
    if (response.status === 409)
      throw Error("GitHub could not read a tree. The repository may be empty.");
    if (!response.ok)
      throw Error(
        "GitHub returned HTTP " + response.status + ". Try again later.",
      );
    const data = await response.json();
    if (
      !Array.isArray(data.tree) ||
      typeof data.truncated !== "boolean" ||
      !/^[0-9a-f]{40,64}$/.test(data.sha)
    )
      throw Error("GitHub returned an unexpected response. Please retry.");
    const issues = scan(data.tree.map((entry) => entry.path)).issues;
    render(
      repo,
      data.sha,
      data.tree.length,
      issues,
      data.truncated,
      false,
      test,
    );
    $("status").textContent = completionMessage(
      issues.length,
      data.truncated,
      test,
    );
  } catch (err) {
    $("status").textContent =
      err.name === "AbortError"
        ? "The scan timed out. Try a smaller repository."
        : err instanceof TypeError
          ? "Could not reach GitHub. Check your connection and retry."
          : err.message;
  } finally {
    clearTimeout(timer);
    setScanning(false);
  }
}
const root = "src/utils/kibana-dashboards/index-pattern/";
render(
  sample,
  testRevision,
  470,
  scan(["zeebe-*.ndjson", "zeebe-payments_*.ndjson"].map((name) => root + name))
    .issues,
  false,
  true,
);

if (location.hostname.endsWith(".github.io")) {
  const owner = location.hostname.split(".")[0];
  $("source").href = "https://github.com/" + owner + "/CloneCheck";
  $("source").hidden = false;
}

// Only an explicit, validated GitHub owner/repo can trigger a shared scan.
function openSharedScan() {
  if (scanning) return;
  if (location.hash === "#test") {
    $("url").value = sample;
    runScan(true);
    return;
  }
  if (!location.hash.startsWith("#repo=")) return;
  const repo = location.hash.slice(6);
  if (!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(repo)) {
    $("status").textContent =
      "Invalid shared link. Enter a public GitHub repository above.";
    return;
  }
  $("url").value = repo;
  $("form").requestSubmit();
}
$("try-test").onclick = (event) => {
  if (scanning) event.preventDefault();
  else if (location.hash === "#test") {
    event.preventDefault();
    openSharedScan();
  }
};
window.addEventListener("hashchange", openSharedScan);
openSharedScan();
