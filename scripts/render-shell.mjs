// Render the static SPA shell to dist/client/index.html.
//
// TanStack Start's own SPA prerender starts a loopback preview server and
// fetches it, which is flaky (ECONNREFUSED / thread limits on shared hosts).
// We instead import the built server bundle directly and ask it for the shell
// HTML — no network involved.
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const serverEntry = path.join(root, "dist/server/server.js");
const clientDir = path.join(root, "dist/client");

process.env.TSS_PRERENDERING = "true";
process.env.TSS_CLIENT_OUTPUT_DIR = clientDir;

if (!existsSync(serverEntry)) {
  console.error("render-shell: missing server bundle:", serverEntry);
  process.exit(1);
}

const mod = await import(pathToFileURL(serverEntry).href);
const res = await mod.default.fetch(new Request("http://localhost/"));

if (!res.ok) {
  console.error("render-shell: unexpected status", res.status);
  process.exit(1);
}

const html = await res.text();
if (!html || html.length < 200) {
  console.error("render-shell: rendered HTML looks too small:", html.length);
  process.exit(1);
}

const out = path.join(clientDir, "index.html");
writeFileSync(out, html);
console.log(`RENDER_OK ${html.length} -> ${path.relative(root, out)}`);
