import { createFileRoute } from "@tanstack/react-router";

import { buildOrder } from "@/lib/checkout";
import {
  getPaypalAccessToken,
  isDemoMode,
  isDemoOrderId,
  newDemoCaptureId,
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

export const Route = createFileRoute("/api/checkout/paypal/capture")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return jsonResponse({ error: "Validation", message: "Invalid JSON body." }, 400);
        }

        const body =
          raw && typeof raw === "object" && !Array.isArray(raw)
            ? (raw as Record<string, unknown>)
            : {};
        const orderId = typeof body["orderId"] === "string" ? body["orderId"].trim() : "";
        if (!orderId) {
          return jsonResponse(
            {
              error: "Validation",
              message: "Missing PayPal order id.",
              fields: { orderId: "Missing order id." },
            },
            400,
          );
        }

        // Re-validate and re-price the order server-side (never trust the client).
        const result = buildOrder(body["payload"]);
        if (!result.ok) {
          return jsonResponse(
            { error: result.error, message: result.message, fields: result.fields },
            400,
          );
        }
        const { order } = result;
        const amount = { currency: "USD", value: formatCents(order.totals.totalCents) };
        const paymentMethod = paymentMethodFrom(body["payload"]);

        if (isDemoMode()) {
          // Demo accepts ids minted by the create handler.
          if (!isDemoOrderId(orderId)) {
            return jsonResponse(
              {
                error: "Validation",
                message: "Unknown order id.",
                fields: { orderId: "Unknown order id." },
              },
              400,
            );
          }
          const captureId = newDemoCaptureId();
          await recordOrder(order, {
            paymentMethod,
            paymentStatus: "paid",
            paymentOrderId: orderId,
            paymentCaptureId: captureId,
          });
          return jsonResponse({
            demo: true,
            status: "COMPLETED",
            orderId,
            captureId,
            amount,
          });
        }

        const token = await getPaypalAccessToken();
        if (!token) {
          await recordOrder(order, {
            paymentMethod,
            paymentStatus: "failed",
            paymentOrderId: orderId,
          });
          return jsonResponse({ error: "Server", message: "Could not capture order." }, 500);
        }

        try {
          // Orders v2: authorize first, capture after Rx verification (later phase).
          const res = await fetch(
            `${paypalBase()}/v2/checkout/orders/${encodeURIComponent(orderId)}/authorize`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              body: "{}",
            },
          );
          if (!res.ok) {
            await recordOrder(order, {
              paymentMethod,
              paymentStatus: "failed",
              paymentOrderId: orderId,
            });
            return jsonResponse({ error: "Server", message: "Could not capture order." }, 500);
          }
          const data = (await res.json()) as {
            status?: string;
            purchase_units?: { payments?: { authorizations?: { id?: string }[] } }[];
          };
          const authorizationId = data.purchase_units?.[0]?.payments?.authorizations?.[0]?.id ?? "";
          const status = data.status ?? "";
          if (!authorizationId && status !== "COMPLETED") {
            await recordOrder(order, {
              paymentMethod,
              paymentStatus: "failed",
              paymentOrderId: orderId,
            });
            return jsonResponse({ error: "Server", message: "Could not capture order." }, 500);
          }
          await recordOrder(order, {
            paymentMethod,
            paymentStatus: "paid",
            paymentOrderId: orderId,
            paymentCaptureId: authorizationId,
          });
          return jsonResponse({
            demo: false,
            status: "COMPLETED",
            orderId,
            captureId: authorizationId,
            amount,
          });
        } catch {
          await recordOrder(order, {
            paymentMethod,
            paymentStatus: "failed",
            paymentOrderId: orderId,
          });
          return jsonResponse({ error: "Server", message: "Could not capture order." }, 500);
        }
      },
    },
  },
});
