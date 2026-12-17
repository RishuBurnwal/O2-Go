import { createFileRoute } from "@tanstack/react-router";

import { errorResponse, jsonResponse, requireAdmin } from "@/lib/admin.server";
import { listOrders, ORDER_STATUSES } from "@/lib/db.server";

export const Route = createFileRoute("/api/admin/orders")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        const url = new URL(request.url);
        const status = url.searchParams.get("status") ?? "all";
        if (status !== "all" && !(ORDER_STATUSES as readonly string[]).includes(status)) {
          return errorResponse("Unknown status filter.");
        }
        const all = await listOrders();
        const counts: Record<string, number> = { all: all.length };
        for (const s of ORDER_STATUSES) counts[s] = 0;
        for (const order of all) {
          const key = String(order["status"]);
          counts[key] = (counts[key] ?? 0) + 1;
        }
        const orders = status === "all" ? all : all.filter((order) => order["status"] === status);
        return jsonResponse({ orders, counts, statuses: ORDER_STATUSES });
      },
    },
  },
});
