import { createFileRoute } from "@tanstack/react-router";

import { catalogPayload } from "@/lib/public.server";

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const Route = createFileRoute("/api/catalog")({
  server: {
    handlers: {
      GET: async () => jsonResponse(await catalogPayload()),
    },
  },
});
