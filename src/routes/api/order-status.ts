import { createFileRoute } from "@tanstack/react-router";

import { str } from "@/lib/db.server";
import { publicOrderStatus } from "@/lib/public.server";

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

async function lookup(input: Record<string, unknown>): Promise<Response> {
  const reference = str(input["reference"], "").trim().toUpperCase();
  const email = str(input["email"], "").trim();
  if (!reference || !email) {
    return jsonResponse(
      { error: "Enter your order number and email address.", message: "Enter your order number and email address." },
      400,
    );
  }
  const order = await publicOrderStatus(reference, email);
  if (!order) {
    return jsonResponse(
      { error: "No order found for that order number and email.", message: "No order found for that order number and email." },
      404,
    );
  }
  return jsonResponse({ ok: true, order });
}

export const Route = createFileRoute("/api/order-status")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        return lookup({
          reference: url.searchParams.get("reference") ?? "",
          email: url.searchParams.get("email") ?? "",
        });
      },
      POST: async ({ request }) => {
        let raw: unknown = {};
        try {
          raw = await request.json();
        } catch {
          raw = {};
        }
        const input =
          raw && typeof raw === "object" && !Array.isArray(raw)
            ? (raw as Record<string, unknown>)
            : {};
        return lookup(input);
      },
    },
  },
});
