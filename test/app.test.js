const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const CloneCheck = require("../docs/scan.js");

const source = fs.readFileSync(
  path.join(__dirname, "..", "docs", "app.js"),
  "utf8",
);

function stubElement(id) {
  return {
    id,
    textContent: "",
    value: "",
    hidden: false,
    className: "",
    disabled: false,
    children: [],
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    append() {},
    replaceChildren() {},
    select() {},
    click() {},
  };
}

function load(tree, { hash = "", truncated = false } = {}) {
  const elements = new Map();
  const element = (id) => {
    if (!elements.has(id)) elements.set(id, stubElement(id));
    return elements.get(id);
  };
  const context = {
    CloneCheck,
    document: {
      getElementById: element,
      createElement: (tag) => stubElement(tag),
      createTextNode: (text) => ({ textContent: text }),
    },
    window: { addEventListener() {}, prompt() {} },
    location: {
      protocol: "https:",
      hash,
      hostname: "chaucong0.github.io",
      pathname: "/CloneCheck/",
      search: "",
    },
    history: { replaceState() {} },
    navigator: { clipboard: { writeText: async () => {} } },
    fetch: async () => ({
      status: 200,
      ok: true,
      json: async () => ({
        tree: tree.map((entry) => ({ path: entry })),
        truncated,
        sha: "a".repeat(40),
      }),
    }),
    setTimeout,
    clearTimeout,
    AbortController,
    console,
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return element;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

test("keeps controls focusable and guards against repeat activation", async () => {
  const element = load([]);
  const url = element("url");
  url.value = "chaucong0/CloneCheck";
  const submit = () => element("form").onsubmit({ preventDefault() {} });
  const pending = submit();
  assert.equal(url.readOnly, true);
  assert.equal(url.disabled, false);
  const actions = ["scan", "example", "try-test"].map(element);
  for (const action of actions) {
    assert.equal(action.disabled, false);
    assert.equal(action.attributes["aria-disabled"], "true");
  }
  element("example").onclick();
  let prevented = false;
  element("try-test").onclick({ preventDefault() { prevented = true; } });
  assert.ok(prevented);
  assert.equal(url.value, "chaucong0/CloneCheck");
  await Promise.all([pending, submit()]);
  assert.equal(url.readOnly, false);
  for (const action of actions)
    assert.equal(action.attributes["aria-disabled"], "false");
});

test("unlocks the controls after a validation error", async () => {
  const element = load([]);
  await element("form").onsubmit({ preventDefault() {} });
  assert.equal(element("url").readOnly, false);
  assert.equal(element("scan").attributes["aria-disabled"], "false");
});

test("announces a completed test scan with its finding count", async () => {
  const element = load(["dir./a", "sub/aux/file"], { hash: "#test" });
  await settle();
  assert.match(element("draft").value, /Suggested name: "_aux"/);
  assert.equal(
    element("status").textContent,
    "Test scan complete. 2 potential checkout problems.",
  );
});

test("announces a clean scan of a repository", async () => {
  const element = load(["src/index.js", "README.md"]);
  element("url").value = "https://github.com/chaucong0/CloneCheck";
  await element("form").onsubmit({ preventDefault() {} });
  assert.equal(
    element("status").textContent,
    "Scan complete. No common filename issues found.",
  );
});

test("keeps a partial scan clearly identified with its count", async () => {
  const element = load(["dir./a"], { truncated: true });
  element("url").value = "https://github.com/chaucong0/CloneCheck";
  await element("form").onsubmit({ preventDefault() {} });
  assert.equal(
    element("status").textContent,
    "Partial scan complete. 1 potential checkout problem in the partial results.",
  );
});
