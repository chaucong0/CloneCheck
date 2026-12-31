"use strict";

// Each input is a Git path, relative to the repository root, with '/' separators.
const CloneCheck = (() => {
  const blocked = /[<>:"\\|?*\x00-\x1f]/;
  const device = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)/i;

  // Quote invisible controls in diagnostics, including terminal and direction controls.
  function visible(text) {
    return text.replace(
      /[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/g,
      (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
    );
  }
  function scan(paths) {
    const seen = new Map(),
      exact = new Set(),
      issues = [];
    function check(path) {
      if (exact.has(path)) return;
      exact.add(path);
      const name = path.slice(path.lastIndexOf("/") + 1);
      const key = path.toLowerCase(),
        rules = [],
        messages = [];
      function flag(rule, message) {
        rules.push(rule);
        messages.push(message);
      }
      const bad = [...new Set([...name].filter((x) => blocked.test(x)))];
      if (bad.length)
        flag(
          "invalid-character",
          "Windows disallows " +
            bad.map((x) => JSON.stringify(x)).join(", ") +
            " in this name. Rename it and update references.",
        );
      if (device.test(name))
        flag(
          "reserved-name",
          "This is a reserved Windows device name. Choose another base name.",
        );
      if (/[. ]$/.test(name))
        flag(
          "trailing-character",
          "Remove trailing dots or spaces for Windows compatibility.",
        );
      if (name.length > 255)
        flag(
          "long-component",
          "Shorten this name to 255 UTF-16 code units or fewer.",
        );
      if (seen.has(key))
        flag(
          "case-conflict",
          "Possible case conflict with " +
            visible(JSON.stringify(seen.get(key))) +
            ". Give the two paths distinct names.",
        );
      else seen.set(key, path);
      if (rules.length)
        issues.push({ path, rules, reason: messages.join(" ") });
    }
    for (const path of paths) {
      // Git's index omits directories. Check each parent once, even in staged scans.
      for (let i = path.indexOf("/"); i >= 0; i = path.indexOf("/", i + 1))
        check(path.slice(0, i));
      check(path);
    }
    return { count: exact.size, issues };
  }
  function parseRepo(input) {
    const m = input
      .trim()
      .replace(/\/+$/, "")
      .replace(/\.git$/i, "")
      .match(
        /^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([a-z0-9-]+)\/([a-z0-9_.-]+)$/i,
      );
    if (!m || /^\.+$/.test(m[2]))
      throw Error(
        "Enter a public repository such as github.com/openMF/mifos-gazelle. Leave out branch and file paths.",
      );
    return m[1] + "/" + m[2];
  }
  return { scan, visible, blocked, parseRepo };
})();
if (typeof module !== "undefined") module.exports = CloneCheck;
