import { createFileRoute } from "@tanstack/react-router";

import { errorResponse, jsonResponse, readJson, requireAdmin } from "@/lib/admin.server";
import {
  deleteProduct,
  getProduct,
  listProducts,
  saveProduct,
  type ProductRow,
} from "@/lib/db.server";

export const Route = createFileRoute("/api/admin/products")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        return jsonResponse({ products: await listProducts() });
      },
      POST: async ({ request }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        const body = await readJson(request);
        try {
          const product = await saveProduct(body as Partial<ProductRow> & { slug: string });
          return jsonResponse({ product }, 201);
        } catch (error) {
          return errorResponse(error instanceof Error ? error.message : "Could not save product.");
        }
      },
      DELETE: async ({ request }) => {
        const denied = await requireAdmin(request);
        if (denied) return denied;
        const body = await readJson(request);
        const slug = typeof body["slug"] === "string" ? body["slug"].trim() : "";
        if (!slug || !(await getProduct(slug))) return errorResponse("Product not found.", 404);
        await deleteProduct(slug);
        return jsonResponse({ ok: true });
      },
    },
  },
});
