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
  // Suggest one component, so a flagged parent can be renamed independently.
  function suggest(path, occupied, nextNumber) {
    const start = path.lastIndexOf("/") + 1;
    const parent = path.slice(0, start).toLowerCase();
    let name =
      path
        .slice(start)
        .replace(/\*+/g, "all")
        .replace(
          /[<>:"\\|?\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]+/g,
          "-",
        )
        .replace(/[. ]+$/, "") || "renamed";
    if (device.test(name) || /^(?:\.git|git~1)$/i.test(name)) name = "_" + name;
    const dot = name.lastIndexOf(".");
    const ext = dot > 0 && name.length - dot <= 32 ? name.slice(dot) : "";
    const stem = name.slice(0, name.length - ext.length);
    const base = parent + name.toLowerCase();
    let number = nextNumber.get(base) || 1;
    for (;;) {
      const suffix = (number === 1 ? "" : "-" + number) + ext;
      const prefix = stem
        .slice(0, 255 - suffix.length)
        .replace(/[\ud800-\udbff]$/, "")
        .replace(/[. ]+$/, "");
      const candidate = (prefix || "renamed") + suffix;
      const key = parent + candidate.toLowerCase();
      number++;
      if (
        occupied.has(key) ||
        device.test(candidate) ||
        /^(?:\.git|git~1)$/i.test(candidate)
      )
        continue;
      occupied.set(key, candidate);
      nextNumber.set(base, number);
      return candidate;
    }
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
            " in this name. Rename it and update references to the old name." +
            (/[?*]/.test(name)
              ? " Keep intentional wildcards in file contents, such as Kibana index patterns. Avoid a global replacement."
              : ""),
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
    // Include later entries, implicit directories and earlier suggestions.
    const nextNumber = new Map();
    for (const issue of issues)
      issue.suggestion = suggest(issue.path, seen, nextNumber);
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
