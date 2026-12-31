"use strict";
const fs = require("node:fs");
const path = require("node:path");
const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "docs", file), "utf8");
const output = path.join(__dirname, "..", "dist");
fs.mkdirSync(output, { recursive: true });
const html = read("index.html").replace(
  /<script src="(scan|app)\.js"><\/script>/g,
  (_, name) => "<script>\n" + read(name + ".js") + "\n</script>",
);
if (html.includes("<script src")) throw Error("Unexpected external script");
fs.writeFileSync(path.join(output, "CloneCheck.html"), html);
