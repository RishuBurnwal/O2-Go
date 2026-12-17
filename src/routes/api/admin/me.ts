import { createFileRoute } from "@tanstack/react-router";

import { errorResponse, jsonResponse, tokenFromRequest } from "@/lib/admin.server";
import { adminUsernameForToken, ensureDefaultAdmin } from "@/lib/db.server";

export const Route = createFileRoute("/api/admin/me")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        await ensureDefaultAdmin();
        const username = await adminUsernameForToken(tokenFromRequest(request));
        if (!username) return errorResponse("Please sign in to continue.", 401);
        return jsonResponse({ ok: true, username });
      },
    },
  },
});
