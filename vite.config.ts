import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

// Static shared hosting (Apache/LiteSpeed, e.g. Hostinger) runs no Node process,
// so `STATIC_HOST=1` emits a pre-rendered SPA shell + assets into .output/public
// that can be served as plain files. Vercel and local dev are unaffected.
const staticHost = process.env["STATIC_HOST"] === "1";

export default defineConfig({
  server: {
    host: "127.0.0.1",
    port: 8080,
    strictPort: true,
  },
  resolve: {
    alias: { "@": `${process.cwd()}/src` },
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/query-core",
    ],
  },
  plugins: [
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tailwindcss(),
    tanstackStart({
      server: { entry: "server" },
      ...(staticHost ? { spa: { enabled: true } } : {}),
    }),
    viteReact(),
    // Vercel sets VERCEL=1 during its build; nitro then emits .vercel/output.
    ...(process.env["VERCEL"] ? [nitro({ preset: "vercel" })] : []),
  ],
});
