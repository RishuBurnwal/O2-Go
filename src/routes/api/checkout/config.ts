import { createFileRoute } from "@tanstack/react-router";

import { isDemoMode } from "@/lib/checkout.server";

/**
 * Authoritative payment configuration for the browser.
 *
 * `demo` is computed on the server (`isDemoMode()`) so the UI can never show a
 * "demo, no charge" button while the server actually calls PayPal. Only the
 * *public* client id is ever returned — the client secret never leaves the
 * server.
 */
export const Route = createFileRoute("/api/checkout/config")({
  server: {
    handlers: {
      GET: async () => {
        const demo = isDemoMode();
        // PayPal client ids are public; prefer the browser-specific var but
        // fall back to the server client id so real mode still works when an
        // operator only sets PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET.
        const clientId =
          process.env["VITE_PAYPAL_CLIENT_ID"] || process.env["PAYPAL_CLIENT_ID"] || null;

        return new Response(JSON.stringify({ demo, clientId }), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});