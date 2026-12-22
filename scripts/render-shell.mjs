// Render the static SPA shell to dist/client/index.html.
//
// TanStack Start's own SPA prerender starts a loopback preview server and
// fetches it, which is flaky (ECONNREFUSED / thread limits on shared hosts).
// We instead import the built server bundle directly and ask it for the shell
// HTML — no network involved.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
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

let html = await res.text();
if (!html || html.length < 200) {
  console.error("render-shell: rendered HTML looks too small:", html.length);
  process.exit(1);
}

// CSS imported as `?url` resolves without the per-build suffix that
// assetFileNames adds, so the referenced name can miss `-<buildId>`. Rewrite
// those references to the actual emitted file so nothing 404s.
const assetsDir = path.join(clientDir, "assets");
const assetNames = existsSync(assetsDir) ? readdirSync(assetsDir) : [];
const refs = [...new Set(html.match(/\/assets\/[A-Za-z0-9_.\-]+/g) ?? [])];
for (const ref of refs) {
  const rel = ref.replace(/^\/assets\//, "");
  if (existsSync(path.join(assetsDir, rel))) continue;
  const base = rel.replace(/(\.[A-Za-z0-9]+)$/, "");
  const ext = path.extname(rel);
  const match = assetNames.find((n) => n.startsWith(base + "-") && n.endsWith(ext));
  if (match) {
    html = html.split(ref).join(`/assets/${match}`);
    console.log(`asset ref: ${rel} -> ${match}`);
  } else {
    console.error(`asset missing with no candidate: ${rel}`);
    process.exit(1);
  }
}
if (html.length < 200) {
  console.error("render-shell: rendered HTML looks too small:", html.length);
  process.exit(1);
}

const out = path.join(clientDir, "index.html");
writeFileSync(out, html);
console.log(`RENDER_OK ${html.length} -> ${path.relative(root, out)}`);
