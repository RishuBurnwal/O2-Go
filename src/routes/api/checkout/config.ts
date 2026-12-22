import { createFileRoute } from "@tanstack/react-router";

import { isDemoMode } from "@/lib/checkout.server";
import { parseJsonObject, query } from "@/lib/db.server";

/**
 * Authoritative payment + checkout configuration for the browser, read from
 * the database just like the production PHP API (`checkout_config()`).
 */
export const Route = createFileRoute("/api/checkout/config")({
  server: {
    handlers: {
      GET: async () => {
        const demo = isDemoMode();
        const clientId =
          process.env["VITE_PAYPAL_CLIENT_ID"] || process.env["PAYPAL_CLIENT_ID"] || null;

        const settingsRows = await query(
          "SELECT * FROM settings WHERE `key` IN ('store.bank', 'checkout.shipping')",
        );
        const settings: Record<string, unknown> = {};
        for (const row of settingsRows) {
          const key = String(row["key"] ?? "");
          const raw = String(row["value"] ?? "");
          try {
            settings[key] = raw ? JSON.parse(raw) : null;
          } catch {
            settings[key] = null;
          }
        }
        const bank = settings["store.bank"] ? parseJsonObject(settings["store.bank"]) : {};
        const shipping = settings["checkout.shipping"] ? parseJsonObject(settings["checkout.shipping"]) : {};

        const couponRows = await query(
          "SELECT * FROM coupons WHERE is_active = 1 ORDER BY id DESC",
        );
        const now = Date.now();
        const coupons = couponRows
          .filter((row) => {
            const starts = row["starts_at"] ? new Date(String(row["starts_at"]).replace(" ", "T")).getTime() : null;
            const ends = row["ends_at"] ? new Date(String(row["ends_at"]).replace(" ", "T")).getTime() : null;
            if (starts !== null && Number.isFinite(starts) && now < starts) return false;
            if (ends !== null && Number.isFinite(ends) && now > ends) return false;
            const limit = row["usage_limit"];
            if (limit !== null && limit !== undefined && Number(row["used_count"] ?? 0) >= Number(limit)) return false;
            return true;
          })
          .map((row) => ({
            code: String(row["code"] ?? ""),
            kind: String(row["kind"] ?? "percent"),
            value: Number(row["value"] ?? 0),
            minSubtotalCents: Number(row["min_subtotal_cents"] ?? 0),
            maxDiscountCents:
              row["max_discount_cents"] !== null && row["max_discount_cents"] !== undefined
                ? Number(row["max_discount_cents"])
                : null,
          }));

        return new Response(
          JSON.stringify({ demo, clientId, bank, shipping, coupons }),
          {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          },
        );
      },
    },
  },
});
