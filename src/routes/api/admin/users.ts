import { createFileRoute } from "@tanstack/react-router";

import { errorResponse, jsonResponse, readJson, requireAdmin } from "@/lib/admin.server";
import { createUser, deleteUser, listUsers, updateUser, type UserRow } from "@/lib/db.server";

export const Route = createFileRoute("/api/admin/users")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        return jsonResponse({ users: await listUsers() });
      },
      POST: async ({ request }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        const body = await readJson(request);
        try {
          const user = await createUser(body as Partial<UserRow>);
          return jsonResponse({ user }, 201);
        } catch (error) {
          return errorResponse(error instanceof Error ? error.message : "Could not create user.");
        }
      },
    },
  },
});
