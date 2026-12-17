import { createFileRoute } from "@tanstack/react-router";

import { buildOrder, type ServerLine } from "@/lib/checkout";
import {
  getPaypalAccessToken,
  isDemoMode,
  newDemoOrderId,
  paypalBase,
} from "@/lib/checkout.server";
import { recordOrder } from "@/lib/orders.server";

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const paymentMethodFrom = (raw: unknown): string => {
  const value =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)["paymentMethod"]
      : undefined;
  return typeof value === "string" && value.trim() ? value.trim() : "card-credit";
};

const formatCents = (cents: number): string => (cents / 100).toFixed(2);

function paypalItems(lines: ServerLine[]) {
  return lines.map((line) => ({
    name: line.name.slice(0, 127),
    quantity: String(line.qty),
    unit_amount: { currency_code: "USD", value: formatCents(line.unitPriceCents) },
  }));
}

export const Route = createFileRoute("/api/checkout/paypal/create")({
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
        const { lines } = order;
        const amount = { currency: "USD", value: formatCents(order.totals.totalCents) };
        const paymentMethod = paymentMethodFrom(raw);

        if (isDemoMode()) {
          const orderId = newDemoOrderId();
          await recordOrder(order, {
            paymentMethod,
            paymentStatus: "pending",
            paymentOrderId: orderId,
          });
          return jsonResponse({
            demo: true,
            orderId,
            amount,
            status: "CREATED",
            reference: order.reference,
            lines,
          });
        }

        const token = await getPaypalAccessToken();
        if (!token) {
          return jsonResponse({ error: "Server", message: "Could not create order." }, 500);
        }

        // PayPal Orders v2 requires item_total + shipping to reconcile with value,
        // otherwise it rejects the order (422). Tax is 0 in demo.
        const paypalAmount = {
          currency_code: "USD",
          value: formatCents(order.totals.totalCents),
          breakdown: {
            item_total: {
              currency_code: "USD",
              value: formatCents(order.totals.subtotalCents),
            },
            shipping: {
              currency_code: "USD",
              value: formatCents(order.totals.shippingCents),
            },
          },
        };

        try {
          const res = await fetch(`${paypalBase()}/v2/checkout/orders`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              intent: "AUTHORIZE",
              purchase_units: [
                {
                  custom_id: order.reference,
                  amount: paypalAmount,
                  items: paypalItems(lines),
                },
              ],
            }),
          });
          if (!res.ok) {
            return jsonResponse({ error: "Server", message: "Could not create order." }, 500);
          }
          const data = (await res.json()) as { id?: string; status?: string };
          if (!data.id) {
            return jsonResponse({ error: "Server", message: "Could not create order." }, 500);
          }
          await recordOrder(order, {
            paymentMethod,
            paymentStatus: "pending",
            paymentOrderId: data.id,
          });
          return jsonResponse({
            demo: false,
            orderId: data.id,
            amount,
            status: data.status ?? "CREATED",
            reference: order.reference,
            lines,
          });
        } catch {
          return jsonResponse({ error: "Server", message: "Could not create order." }, 500);
        }
      },
    },
  },
});
