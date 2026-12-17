import { createFileRoute } from "@tanstack/react-router";

import { errorResponse, jsonResponse, readJson, requireAdmin } from "@/lib/admin.server";
import { deleteOrder, getOrder, isOrderStatus, updateOrder } from "@/lib/db.server";

export const Route = createFileRoute("/api/admin/orders/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        const order = await getOrder(params.id);
        if (!order) return errorResponse("Order not found.", 404);
        return jsonResponse({ order });
      },
      PATCH: async ({ request, params }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        const body = await readJson(request);
        const patch: Record<string, unknown> = {};
        if (body["status"] !== undefined) {
          if (!isOrderStatus(body["status"])) return errorResponse("Invalid order status.");
          patch["status"] = body["status"];
        }
        if (body["notes"] !== undefined) patch["notes"] = String(body["notes"]);
        if (body["paymentMethod"] !== undefined)
          patch["paymentMethod"] = String(body["paymentMethod"]);
        if (body["paymentStatus"] !== undefined)
          patch["paymentStatus"] = String(body["paymentStatus"]);
        const order = await updateOrder(params.id, patch);
        if (!order) return errorResponse("Order not found.", 404);
        return jsonResponse({ order });
      },
      DELETE: async ({ request, params }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        if (!(await deleteOrder(params.id))) return errorResponse("Order not found.", 404);
        return jsonResponse({ ok: true });
      },
    },
  },
});
