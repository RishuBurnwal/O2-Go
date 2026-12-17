import { createFileRoute } from "@tanstack/react-router";

import { errorResponse, jsonResponse, readJson, requireAdmin } from "@/lib/admin.server";
import {
  deleteAccessory,
  listAccessories,
  saveAccessory,
  type AccessoryRow,
} from "@/lib/db.server";

export const Route = createFileRoute("/api/admin/accessories")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        return jsonResponse({ accessories: await listAccessories() });
      },
      POST: async ({ request }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        const body = await readJson(request);
        try {
          const accessory = await saveAccessory(body as Partial<AccessoryRow> & { id: string });
          return jsonResponse({ accessory }, 201);
        } catch (error) {
          return errorResponse(
            error instanceof Error ? error.message : "Could not save accessory.",
          );
        }
      },
      DELETE: async ({ request }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        const body = await readJson(request);
        const id = typeof body["id"] === "string" ? body["id"].trim() : "";
        if (!id || !(await deleteAccessory(id))) return errorResponse("Accessory not found.", 404);
        return jsonResponse({ ok: true });
      },
    },
  },
});
