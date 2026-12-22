# Admin Panel — Modules

Each module lists: UI route, API endpoints, permission(s), backing tables, audit actions.

## 1. Dashboard — `/admin/dashboard`
- `GET /api/admin/dashboard` (`dashboard.view`). Order metrics (`orders`, `byStatus`, `daily`) are nulled unless the caller also has `orders.view`.
- Returns order totals/revenue, `byStatus`, `byFulfillment`, `byRxStatus`, `byPaymentStatus`, 30-day `daily` series, and `counts` (products, publishedProducts, accessories, posts, publishedPosts, reviews, pendingReviews, leads, newLeads, users, coupons, rxPending, refundsPending).
- UI also loads `/api/admin/orders` and `/api/admin/leads` only when the role can view them.

## 2. Orders — `/admin/orders`
- `GET /api/admin/orders` (`orders.view`) — list + status counts; optional `?status=`.
- `GET /api/admin/orders/<id>` (`orders.view`) — detail with items (`requiresRx` per line).
- `PATCH /api/admin/orders/<id>` (`orders.edit`) — `status`, `fulfillmentStatus`, `rxStatus`, `notes`, `couponCode`; cancellation sets `cancelled_at` and fulfillment `cancelled`.
- `DELETE /api/admin/orders/<id>` (`orders.delete`).
- `GET /api/admin/orders/export` (`orders.export`) — CSV download, logged as `orders.export`.
- Audit: `order.update`, `order.delete`, `orders.export`.
- UI: status filter tabs + colour coding (green/yellow/red), search, detail modal with payment/totals/discount, fulfillment + Rx dropdowns, admin note, delete, CSV export button when permitted.

## 3. Prescription review (Rx) — `/admin/rx`
- `GET /api/admin/rx` (`rx.view`) — list, `?status=` filter.
- `GET /api/admin/rx/<id>` (`rx.view`) — one case + documents.
- `POST|PATCH /api/admin/rx/<id>` (`rx.review`) — decision `approved | rejected | needs_clarification`; reason required unless approved. Updates `rx_cases` and `orders.rx_status`.
- Audit: `rx.decide` (before/after).
- UI: status tabs, case table, decision modal with reason and document list.

## 4. Fulfillment / shipments — `/admin/shipments`
- `GET /api/admin/shipments` (`fulfillment.view`), optional `?orderId=`.
- `POST /api/admin/shipments` (`fulfillment.edit`) — carrier, tracking (unique), status; aligns `orders.fulfillment_status` (`pending`→`processing`, else shipment status).
- `PATCH /api/admin/shipments/<id>` (`fulfillment.edit`).
- `DELETE /api/admin/shipments/<id>` (`fulfillment.delete`).
- Audit: `shipment.create`, `shipment.update`, `shipment.delete`.
- UI: create form (order ref/id, carrier, tracking, status), table with inline status change + delete.

## 5. Payments & refunds — `/admin/refunds`
- `GET /api/admin/refunds` (`finance.view`).
- `POST /api/admin/refunds` (`finance.edit`) — defaults amount to order total; rejects if completed refunds would exceed order total; sets `orders.payment_status` to `refunded` (full) or `partial_refund` (partial).
- `PATCH /api/admin/refunds/<id>` (`finance.edit`) — status change (pending/approved/completed/failed).
- `POST /api/admin/reconciliations` (`finance.edit`) — record bank transfer: inserts `manual_reconciliations` (unique bank reference), marks order `paid`/`partially_paid` and `confirmed`.
- Audit: `refund.create`, `refund.update`, `order.reconcile`.
- UI: reconcile form, refund form, refund history with inline status.

## 6. Catalog
### Products — `/admin/products`
- `GET /api/admin/products` (`catalog.view`), `POST /api/admin/products` (`catalog.edit`), `DELETE /api/admin/products` (`products.delete`).
- Fields: price/listPrice/salePrice + sale window, description, GTIN/MPN, requiresRx, inventoryBehavior, stockStatus (`available|lead_time|backorder|unavailable`), purchaseLimit, supplierRef, supplierCost, SEO title/description, canonicalPolicy, indexStatus, and battery/variant options (id, label, price, sku, stockStatus `in_stock|out_of_stock|backorder`, isActive).
- Variant rows are replaced on save (delete + re-insert by position).
- Audit: `product.create`, `product.update`, `product.delete`.

### Accessories — `/admin/accessories`
- `GET/POST /api/admin/accessories` (`accessories.view` / `accessories.edit`), `DELETE` (`accessories.edit` on item route).
- Audit: `accessory.save`, `accessory.delete`.

### Brands — `/admin/brands`
- `GET/POST /api/admin/brands` (`brands.view` / `brands.edit`), `PATCH|DELETE /api/admin/brands/<slug>` (`brands.edit` / `brands.delete`).
- Audit: `brand.create`, `brand.update`, `brand.delete`.

### Coupons — `/admin/coupons`
- `GET/POST /api/admin/coupons` (`coupons.view` / `coupons.edit`), `PATCH|DELETE /api/admin/coupons/<id>` (`coupons.edit` / `coupons.delete`).
- Audit: `coupon.save`, `coupon.update`, `coupon.delete`.

## 7. Content
### Blog posts — `/admin/posts` — `content.view|edit|delete` — audit `post.create|update|delete`.
### FAQs — `/admin/faqs` — `content.view|edit|delete` — audit `faq.save|update|delete`.
### Reviews — `/admin/reviews` — `reviews.view|edit|delete` — audit `review.save|update|delete`.

## 8. CRM
### Leads (Need Help) — `/admin/leads` — `leads.view|edit|delete` — audit `lead.update|delete`.
### Customers — `/admin/users` — `customers.view|edit|delete` — audit `customer.create|update|delete`.

## 9. Team — `/admin/team`
- `GET /api/admin/team` — any signed-in admin; returns accounts + `roles` + `me` + `myRole` (write access is owner-only via `require_owner()`).
- `POST /api/admin/team`, `PATCH|DELETE /api/admin/team/<username>` — owner only. Guards: cannot disable or delete yourself, cannot demote your own owner role. Disabling/deleting removes sessions.
- Audit: `admin.create`, `admin.update`, `admin.delete`.

## 10. Settings — `/admin/settings`
- `GET /api/admin/settings` (`settings.view`), `POST|PATCH /api/admin/settings` (`settings.edit`).
- Audit: `settings.update`.

## 11. My account — `/admin/profile`
- `POST /api/admin/account` — change own password (requires current password; bcrypt for new hash); revokes other sessions.

## 12. Audit log — `/admin/audit`
- `GET /api/admin/audit?limit=&entity=` (`audit.view`).
- UI entity filter, table (when/actor/action/entity/ip), modal with before/after JSON.

## Test coverage mapping
Admin UI is exercised by `src/test/admin-panel.test.tsx` (redirect when unauthenticated, orders page, products/users pages). Other admin modules are not unit-tested (see `TEST_REPORT.md`).
