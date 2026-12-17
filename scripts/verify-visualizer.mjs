import fs from "node:fs";

const html = fs.readFileSync("db/database-visualizer.html", "utf8");
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) {
  console.error("no script block");
  process.exit(1);
}
const script = m[1];
// Extract SCHEMA json and check it parses.
const jsonMatch = script.match(/const SCHEMA = ([\s\S]*?);\r?\nconst el =/);
if (!jsonMatch) {
  console.error("no SCHEMA block");
  process.exit(1);
}
const schema = JSON.parse(jsonMatch[1]);
console.log("SCHEMA parsed -> tables:", schema.tables.length, "rows:", schema.tables.reduce((s, t) => s + t.rows, 0));

// Syntax-check the rest of the script by compiling it (DOM not executed).
new Function("document", "window", script.replace(/const SCHEMA = [\s\S]*?;\r?\nconst el =/, "const SCHEMA = __S__;\nconst el =").replace("__S__", "{}"));
console.log("script syntax OK");
