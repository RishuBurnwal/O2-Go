import { createFileRoute } from "@tanstack/react-router";

import { buildOrder } from "@/lib/checkout";
import { recordOrder } from "@/lib/orders.server";

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/**
 * Bank transfer is a manual method: the order is recorded immediately with
 * status `pending` and stays there until an admin confirms the transfer.
 */
export const Route = createFileRoute("/api/checkout/bank-transfer")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return jsonResponse({ error: "Validation", message: "Invalid JSON body." }, 400);
        }

        const result = buildOrder(raw);
        if (!result.ok) {
          return jsonResponse(
            { error: result.error, message: result.message, fields: result.fields },
            400,
          );
        }

        const { order } = result;
        const saved = await recordOrder(order, {
          paymentMethod: "bank-transfer",
          paymentStatus: "pending",
        });

        return jsonResponse({
          status: "pending",
          reference: order.reference,
          orderId: saved["reference"],
          amount: { currency: "USD", value: (order.totals.totalCents / 100).toFixed(2) },
        });
      },
    },
  },
});
