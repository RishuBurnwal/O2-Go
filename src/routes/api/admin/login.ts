import { createFileRoute } from "@tanstack/react-router";

import { errorResponse, readJson, tokenFromRequest } from "@/lib/admin.server";
import {
  createAdminSession,
  deleteAdminSession,
  ensureDefaultAdmin,
  verifyAdmin,
} from "@/lib/db.server";

const COOKIE_MAX_AGE = 7 * 24 * 60 * 60;

export const Route = createFileRoute("/api/admin/login")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await readJson(request);
        const username = typeof body["username"] === "string" ? body["username"].trim() : "";
        const password = typeof body["password"] === "string" ? body["password"] : "";
        if (!username || !password) {
          return errorResponse("Enter your username and password.");
        }
        ensureDefaultAdmin();
        if (!verifyAdmin(username, password)) {
          return errorResponse("Invalid username or password.", 401);
        }
        const token = createAdminSession(username);
        return new Response(JSON.stringify({ ok: true, username, token }), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "cache-control": "no-store",
            "set-cookie": `o2go_admin=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}`,
          },
        });
      },
      DELETE: async ({ request }) => {
        deleteAdminSession(tokenFromRequest(request));
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "cache-control": "no-store",
            "set-cookie": "o2go_admin=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
          },
        });
      },
    },
  },
});
