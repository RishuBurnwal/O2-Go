import { createFileRoute } from "@tanstack/react-router";

import { handleAdminRequest } from "@/lib/admin-router.server";

/**
 * Single catch-all for `/api/admin/*`. Every admin module (login, dashboard,
 * orders, products, accessories, users, team, posts, faqs, reviews, brands,
 * coupons, leads, settings, rx, shipments, refunds, audit) is dispatched here
 * and backed by MariaDB — same contract as the production PHP API.
 */
export const Route = createFileRoute("/api/admin/$")({
  server: {
    handlers: {
      GET: ({ request }) => handleAdminRequest(request),
      POST: ({ request }) => handleAdminRequest(request),
      PATCH: ({ request }) => handleAdminRequest(request),
      PUT: ({ request }) => handleAdminRequest(request),
      DELETE: ({ request }) => handleAdminRequest(request),
    },
  },
});
