import { createFileRoute } from "@tanstack/react-router";

import { HttpError } from "@/lib/db.server";
import { createLead } from "@/lib/public.server";

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const Route = createFileRoute("/api/leads")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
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
          return jsonResponse(await createLead(input));
        } catch (error) {
          if (error instanceof HttpError) {
            return jsonResponse({ error: error.message, message: error.message, ...(error.extra ?? {}) }, error.status);
          }
          return jsonResponse(
            { error: "Could not send your message. Please try again.", message: "Could not send your message. Please try again." },
            500,
          );
        }
      },
    },
  },
});
