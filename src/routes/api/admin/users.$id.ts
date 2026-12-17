import { createFileRoute } from "@tanstack/react-router";

import { errorResponse, jsonResponse, parseId, readJson, requireAdmin } from "@/lib/admin.server";
import { deleteUser, updateUser, type UserRow } from "@/lib/db.server";

export const Route = createFileRoute("/api/admin/users/$id")({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        const id = parseId(params.id);
        if (!id) return errorResponse("Invalid user id.");
        const body = await readJson(request);
        const user = await updateUser(id, body as Partial<UserRow>);
        if (!user) return errorResponse("User not found.", 404);
        return jsonResponse({ user });
      },
      DELETE: async ({ request, params }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        const id = parseId(params.id);
        if (!id) return errorResponse("Invalid user id.");
        if (!(await deleteUser(id))) return errorResponse("User not found.", 404);
        return jsonResponse({ ok: true });
      },
    },
  },
});
