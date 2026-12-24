/**
 * Admin API dispatcher — the single `/api/admin/*` entry point used by the
 * statically built panel. Mirrors the production PHP front controller
 * (`public/api/index.php`) route-for-route so dev, tests and production behave
 * identically and every value is read/written in MariaDB.
 */
import {
  ADMIN_IDLE_SECONDS,
  ADMIN_ROLES,
  adminPermissions,
  adminRole,
  auditLog,
  changeOwnPassword,
  createAdminSession,
  deleteAdminAccount,
  deleteAdminSession,
  ensureDefaultAdmin,
  getAdminRow,
  listAdmins,
  listAuditLog,
  requireOwner,
  saveAdmin,
  verifyAdmin,
} from "./admin-auth.server";
import {
  dashboardMetrics,
  decideRxCase,
  deleteBrand,
  deleteCoupon,
  deleteFaq,
  deleteLead,
  deletePost,
  deleteReview,
  deleteShipment,
  getRxCase,
  listBrandsAdmin,
  listCoupons,
  listFaqs,
  listLeads,
  listPosts,
  listRefunds,
  listReviewsAdmin,
  listRxCases,
  listSettingsAdmin,
  listShipments,
  recordReconciliation,
  saveBrand,
  saveCoupon,
  saveFaq,
  savePost,
  saveRefund,
  saveReview,
  saveSettings,
  saveShipment,
  updateBrand,
  updateLead,
} from "./admin-content.server";
import {
  errorResponse,
  jsonResponse,
  methodNotAllowed,
  readJson,
  requireAdminContext,
  tokenFromRequest,
  type AdminContext,
} from "./admin.server";
import {
  HttpError,
  ORDER_STATUSES,
  RX_STATUSES,
  deleteAccessory,
  deleteOrder,
  deleteProduct,
  deleteUser,
  getOrder,
  getProduct,
  listAccessories,
  listOrders,
  listProducts,
  listUsers,
  createUser,
  saveAccessory,
  saveProduct,
  updateOrder,
  updateUser,
  createOrder,
  hasOwn,
  str,
  num,
  query,
  queryOne,
  getPool,
} from "./db.server";

const IDLE_COOKIE_MAX_AGE = ADMIN_IDLE_SECONDS;

const cookieHeader = (token: string, maxAge: number): string =>
  `o2go_admin=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;

const clearCookieHeader = (): string =>
  "o2go_admin=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";

function can(ctx: AdminContext, permission: string): boolean {
  return ctx.permissions.includes("*") || ctx.permissions.includes(permission);
}

function requireCan(ctx: AdminContext, permission: string): void {
  if (!can(ctx, permission)) {
    throw new HttpError("You do not have permission to perform this action.", 403);
  }
}

function clientIp(request: Request | undefined): string {
  return (request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "").slice(0, 64);
}

function parseBody(request: Request): Promise<Record<string, unknown>> {
  return readJson(request);
}

function idSegment(raw: string | undefined, label: string): number {
  const id = Number(raw);
  if (!/^\d+$/.test(String(raw ?? "")) || !Number.isInteger(id) || id <= 0) {
    throw new HttpError(`Invalid ${label} id.`, 400);
  }
  return id;
}

function csvEscape(value: unknown): string {
  const text = typeof value === "string" || typeof value === "number" ? String(value) : "";
  return `"${text.replace(/"/g, '""')}"`;
}

function audit(
  ctx: AdminContext,
  action: string,
  entity: string,
  entityId: string,
  before: unknown,
  after: unknown,
): Promise<void> {
  return auditLog(ctx.username, action, entity, entityId, before, after, clientIp(ctx.request));
}

async function readContext(request: Request): Promise<AdminContext> {
  const ctx = await requireAdminContext(request);
  ctx.request = request;
  return ctx;
}

/* ---------------------------------- router -------------------------------- */

export async function handleAdminRequest(request: Request): Promise<Response> {
  const method = request.method.toUpperCase();
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean);
  // /api/admin/<resource>/<...>
  if (parts[0] !== "api" || parts[1] !== "admin") return errorResponse("Not found.", 404);
  const rest = parts.slice(2);
  const resource = rest[0] ?? "";
  const id = rest[1];

  try {
    /* ------------------------------ login --------------------------------- */
    if (resource === "login" && rest.length === 1) {
      if (method === "POST") {
        await ensureDefaultAdmin();
        const body = await parseBody(request);
        const username = str(body["username"], "").trim();
        const password = str(body["password"], "");
        if (!username || !password) {
          throw new HttpError("Enter your username and password.", 400);
        }
        const ok = await verifyAdmin(username, password, clientIp(request));
        if (!ok) throw new HttpError("Invalid username or password.", 401);
        const role = await adminRole(username);
        const session = await createAdminSession(username, {
          ip: clientIp(request),
          userAgent: request.headers.get("user-agent") ?? "",
        });
        return jsonResponse(
          {
            ok: true,
            username,
            role,
            permissions: adminPermissions(role),
            token: session.token,
            session: session.session,
          },
          200,
          { "set-cookie": cookieHeader(session.token, IDLE_COOKIE_MAX_AGE) },
        );
      }
      if (method === "DELETE") {
        await deleteAdminSession(tokenFromRequest(request));
        return jsonResponse({ ok: true }, 200, { "set-cookie": clearCookieHeader() });
      }
      return methodNotAllowed();
    }

    /* ----------------------- authenticated requests ---------------------- */
    const ctx = await readContext(request);
    void ctx;

    if (resource === "me" && rest.length === 1) {
      return jsonResponse({
        ok: true,
        username: ctx.username,
        role: ctx.role,
        permissions: ctx.permissions,
        session: ctx.session,
      });
    }
    if (resource === "heartbeat" && rest.length === 1) {
      return jsonResponse({
        ok: true,
        username: ctx.username,
        role: ctx.role,
        permissions: ctx.permissions,
        session: ctx.session,
      });
    }

    /* ------------------------------ dashboard ---------------------------- */
    if (resource === "dashboard" && rest.length === 1) {
      requireCan(ctx, "dashboard.view");
      if (method !== "GET") return methodNotAllowed();
      const metrics = await dashboardMetrics();
      if (!can(ctx, "orders.view")) {
        metrics["orders"] = null;
        metrics["byStatus"] = {};
        metrics["daily"] = [];
      }
      return jsonResponse({ metrics, generatedAt: new Date().toISOString() });
    }

    /* -------------------------------- audit ------------------------------ */
    if (resource === "audit" && rest.length === 1) {
      requireCan(ctx, "audit.view");
      if (method !== "GET") return methodNotAllowed();
      const limit = Math.max(1, Math.min(500, Number(url.searchParams.get("limit") ?? 200) || 200));
      const entity = (url.searchParams.get("entity") ?? "").trim();
      return jsonResponse({ entries: await listAuditLog(limit, entity) });
    }

    /* ------------------------------- rx cases ----------------------------- */
    if (resource === "rx" && rest.length === 1) {
      requireCan(ctx, "rx.view");
      if (method !== "GET") return methodNotAllowed();
      const status = (url.searchParams.get("status") ?? "all").trim();
      if (status !== "all" && !(RX_STATUSES as readonly string[]).includes(status)) {
        throw new HttpError("Unknown prescription status filter.", 400);
      }
      return jsonResponse({ cases: await listRxCases(status), statuses: RX_STATUSES });
    }
    if (resource === "rx" && rest.length === 2) {
      const rxId = idSegment(id, "prescription case");
      if (method === "GET") {
        requireCan(ctx, "rx.view");
        const rxCase = await getRxCase(rxId);
        if (!rxCase) throw new HttpError("Prescription case not found.", 404);
        return jsonResponse({ case: rxCase });
      }
      if (method === "POST" || method === "PATCH") {
        requireCan(ctx, "rx.review");
        const body = await parseBody(request);
        const status = str(body["status"] ?? body["decision"], "");
        const reason = str(body["reason"] ?? body["decisionReason"], "").trim();
        if (!["approved", "rejected", "needs_clarification"].includes(status)) {
          throw new HttpError("Decision must be approved, rejected or needs_clarification.", 400);
        }
        if (status !== "approved" && reason === "") {
          throw new HttpError("Add a reason for the decision.", 400);
        }
        const rxCase = await decideRxCase(rxId, status, reason, ctx.username);
        return jsonResponse({ ok: true, case: rxCase });
      }
      return methodNotAllowed();
    }

    /* ------------------------------ shipments ---------------------------- */
    if (resource === "shipments" && rest.length === 1) {
      requireCan(ctx, "fulfillment.view");
      if (method === "GET") {
        const orderId = Number(url.searchParams.get("orderId") ?? 0) || 0;
        return jsonResponse({ shipments: await listShipments(orderId) });
      }
      if (method === "POST") {
        requireCan(ctx, "fulfillment.edit");
        const body = await parseBody(request);
        const shipment = await saveShipment(body, ctx.username);
        return jsonResponse({ ok: true, shipment }, 201);
      }
      return methodNotAllowed();
    }
    if (resource === "shipments" && rest.length === 2) {
      const shipmentId = idSegment(id, "shipment");
      if (method === "PATCH") {
        requireCan(ctx, "fulfillment.edit");
        const body = await parseBody(request);
        body["id"] = shipmentId;
        const shipment = await saveShipment(body, ctx.username);
        return jsonResponse({ ok: true, shipment });
      }
      if (method === "DELETE") {
        requireCan(ctx, "fulfillment.delete");
        if (!(await deleteShipment(shipmentId, ctx.username))) {
          throw new HttpError("Shipment not found.", 404);
        }
        return jsonResponse({ ok: true });
      }
      return methodNotAllowed();
    }

    /* ------------------------------- refunds ----------------------------- */
    if (resource === "refunds" && rest.length === 1) {
      requireCan(ctx, "finance.view");
      if (method === "GET") {
        const orderId = Number(url.searchParams.get("orderId") ?? 0) || 0;
        return jsonResponse({ refunds: await listRefunds(orderId) });
      }
      if (method === "POST") {
        requireCan(ctx, "finance.edit");
        const refund = await saveRefund(await parseBody(request), ctx.username);
        return jsonResponse({ ok: true, refund }, 201);
      }
      return methodNotAllowed();
    }
    if (resource === "refunds" && rest.length === 2) {
      requireCan(ctx, "finance.edit");
      const refundId = idSegment(id, "refund");
      if (method !== "PATCH") return methodNotAllowed();
      const body = await parseBody(request);
      body["id"] = refundId;
      const refund = await saveRefund(body, ctx.username);
      return jsonResponse({ ok: true, refund });
    }

    /* --------------------------- reconciliations ------------------------- */
    if (resource === "reconciliations" && rest.length === 1) {
      requireCan(ctx, "finance.edit");
      if (method !== "POST") return methodNotAllowed();
      const reconciliation = await recordReconciliation(await parseBody(request), ctx.username);
      return jsonResponse({ ok: true, reconciliation }, 201);
    }

    /* -------------------------------- orders ----------------------------- */
    if (resource === "orders" && rest.length === 1) {
      requireCan(ctx, "orders.view");
      if (method !== "GET") return methodNotAllowed();
      const status = url.searchParams.get("status") ?? "all";
      if (status !== "all" && !(ORDER_STATUSES as readonly string[]).includes(status)) {
        throw new HttpError("Unknown status filter.", 400);
      }
      const all = await listOrders();
      const counts: Record<string, number> = { all: all.length };
      for (const s of ORDER_STATUSES) counts[s] = 0;
      for (const order of all) {
        const key = str(order["status"], "");
        counts[key] = (counts[key] ?? 0) + 1;
      }
      const orders =
        status === "all" ? all : all.filter((order) => str(order["status"], "") === status);
      return jsonResponse({ orders, counts, statuses: ORDER_STATUSES });
    }
    if (resource === "orders" && rest.length === 2) {
      if (id === "export") {
        requireCan(ctx, "orders.export");
        if (method !== "GET") return methodNotAllowed();
        const rows = [
          "Reference,Status,PaymentStatus,FulfillmentStatus,RxStatus,Customer,Email,TotalCents,Coupon,CreatedAt",
        ];
        for (const o of await listOrders()) {
          rows.push(
            [
              csvEscape(o["reference"]),
              csvEscape(o["status"]),
              csvEscape(o["paymentStatus"]),
              csvEscape(o["fulfillmentStatus"] ?? ""),
              csvEscape(o["rxStatus"] ?? ""),
              csvEscape(o["customerName"]),
              csvEscape(o["customerEmail"]),
              csvEscape(o["totalCents"]),
              csvEscape(o["couponCode"] ?? ""),
              csvEscape(o["createdAt"]),
            ].join(","),
          );
        }
        await audit(ctx, "orders.export", "order", "all", null, { count: rows.length - 1 });
        return new Response(rows.join("\n") + "\n", {
          status: 200,
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": `attachment; filename="o2go-orders-${new Date()
              .toISOString()
              .replace(/[-:T]/g, "")
              .slice(0, 14)}.csv"`,
            "cache-control": "no-store",
          },
        });
      }
      const orderId = id ?? "";
      if (method === "GET") {
        requireCan(ctx, "orders.view");
        const order = await getOrder(orderId);
        if (!order) throw new HttpError("Order not found.", 404);
        return jsonResponse({ order });
      }
      if (method === "PATCH") {
        requireCan(ctx, "orders.edit");
        const before = await getOrder(orderId);
        if (!before) throw new HttpError("Order not found.", 404);
        const order = await updateOrder(orderId, await parseBody(request));
        if (!order) throw new HttpError("Order not found.", 404);
        await audit(ctx, "order.update", "order", String(order["id"]), before, order);
        return jsonResponse({ order });
      }
      if (method === "DELETE") {
        requireCan(ctx, "orders.delete");
        const before = await getOrder(orderId);
        if (!before || !(await deleteOrder(orderId))) {
          throw new HttpError("Order not found.", 404);
        }
        await audit(ctx, "order.delete", "order", String(before["id"]), before, null);
        return jsonResponse({ ok: true });
      }
      return methodNotAllowed();
    }

    /* ------------------------------ products ----------------------------- */
    if (resource === "products" && rest.length === 1) {
      if (method === "GET") {
        requireCan(ctx, "catalog.view");
        return jsonResponse({ products: await listProducts() });
      }
      if (method === "POST") {
        requireCan(ctx, "catalog.edit");
        const input = await parseBody(request);
        const slugInput = str(input["slug"], "").trim().toLowerCase();
        const before = slugInput ? await getProduct(slugInput) : null;
        const saved = await saveProduct(input);
        await audit(
          ctx,
          before ? "product.update" : "product.create",
          "product",
          saved.slug,
          before,
          saved,
        );
        return jsonResponse({ product: saved }, 201);
      }
      if (method === "DELETE") {
        requireCan(ctx, "products.delete");
        const body = await parseBody(request);
        const slug = str(body["slug"], "").trim();
        const before = slug ? await getProduct(slug) : null;
        if (!slug || !before) throw new HttpError("Product not found.", 404);
        await deleteProduct(slug);
        await audit(ctx, "product.delete", "product", slug, before, null);
        return jsonResponse({ ok: true });
      }
      return methodNotAllowed();
    }

    /* ----------------------------- accessories --------------------------- */
    if (resource === "accessories" && rest.length === 1) {
      if (method === "GET") {
        requireCan(ctx, "accessories.view");
        return jsonResponse({ accessories: await listAccessories() });
      }
      if (method === "POST") {
        requireCan(ctx, "accessories.edit");
        const saved = await saveAccessory(await parseBody(request));
        await audit(ctx, "accessory.save", "accessory", saved.id, null, saved);
        return jsonResponse({ accessory: saved }, 201);
      }
      if (method === "DELETE") {
        requireCan(ctx, "accessories.edit");
        const body = await parseBody(request);
        const accessoryId = str(body["id"], "").trim();
        if (!accessoryId || !(await deleteAccessory(accessoryId))) {
          throw new HttpError("Accessory not found.", 404);
        }
        await audit(ctx, "accessory.delete", "accessory", accessoryId, null, null);
        return jsonResponse({ ok: true });
      }
      return methodNotAllowed();
    }

    /* ------------------------------- account ----------------------------- */
    if (resource === "account" && rest.length === 1) {
      if (method !== "POST") return methodNotAllowed();
      const body = await parseBody(request);
      await changeOwnPassword(
        ctx.username,
        str(body["currentPassword"], ""),
        str(body["newPassword"], ""),
        ctx.token,
      );
      return jsonResponse({ ok: true });
    }

    /* -------------------------------- team ------------------------------- */
    if (resource === "team" && rest.length === 1) {
      if (method === "GET") {
        requireCan(ctx, "team.view");
        return jsonResponse({
          admins: await listAdmins(),
          roles: ADMIN_ROLES,
          me: ctx.username,
          myRole: await adminRole(ctx.username),
        });
      }
      if (method === "POST") {
        await requireOwner(ctx.username);
        const input = await parseBody(request);
        const created = await getAdminRow(str(input["username"], "").trim());
        const result = await saveAdmin(input, ctx.username);
        const saved = await getAdminRow(result.username);
        await audit(
          ctx,
          created ? "admin.update" : "admin.create",
          "admin",
          result.username,
          created,
          saved,
        );
        return jsonResponse({ ok: true, admins: result.admins, username: result.username });
      }
      return methodNotAllowed();
    }
    if (resource === "team" && rest.length === 2) {
      await requireOwner(ctx.username);
      const target = decodeURIComponent(id ?? "");
      if (method === "PATCH") {
        const body = await parseBody(request);
        body["username"] = target;
        if (target === ctx.username && hasOwn(body, "isActive") && !body["isActive"]) {
          throw new HttpError("You cannot disable your own account.", 400);
        }
        if (
          target === ctx.username &&
          hasOwn(body, "role") &&
          str(body["role"], "") !== "owner"
        ) {
          throw new HttpError("You cannot demote your own owner account.", 400);
        }
        const before = await getAdminRow(target);
        if (!before) throw new HttpError("Admin not found.", 404);
        const result = await saveAdmin(body, ctx.username);
        await audit(ctx, "admin.update", "admin", target, before, await getAdminRow(target));
        return jsonResponse({ ok: true, admins: result.admins, username: result.username });
      }
      if (method === "DELETE") {
        if (target === ctx.username) {
          throw new HttpError("You cannot delete your own account.", 400);
        }
        const before = await getAdminRow(target);
        if (!before) throw new HttpError("Admin not found.", 404);
        await deleteAdminAccount(target);
        await audit(ctx, "admin.delete", "admin", target, before, null);
        return jsonResponse({ ok: true, admins: await listAdmins() });
      }
      return methodNotAllowed();
    }

    /* -------------------------------- posts ------------------------------ */
    if (resource === "posts" && rest.length === 1) {
      if (method === "GET") {
        requireCan(ctx, "content.view");
        return jsonResponse({ posts: await listPosts() });
      }
      if (method === "POST") {
        requireCan(ctx, "content.edit");
        const saved = await savePost(await parseBody(request));
        await audit(ctx, "post.create", "post", String(saved["id"] ?? ""), null, saved);
        return jsonResponse({ ok: true, post: saved, posts: await listPosts() });
      }
      return methodNotAllowed();
    }
    if (resource === "posts" && rest.length === 2) {
      const postId = idSegment(id, "post");
      if (method === "PATCH") {
        requireCan(ctx, "content.edit");
        const body = await parseBody(request);
        body["id"] = postId;
        const before = (await listPosts()).find((p) => Number(p["id"]) === postId) ?? null;
        const saved = await savePost(body);
        await audit(ctx, "post.update", "post", String(postId), before, saved);
        return jsonResponse({ ok: true, post: saved, posts: await listPosts() });
      }
      if (method === "DELETE") {
        requireCan(ctx, "content.delete");
        if (!(await deletePost(postId))) throw new HttpError("Post not found.", 404);
        await audit(ctx, "post.delete", "post", String(postId), null, null);
        return jsonResponse({ ok: true, posts: await listPosts() });
      }
      return methodNotAllowed();
    }

    /* --------------------------------- faqs ------------------------------ */
    if (resource === "faqs" && rest.length === 1) {
      if (method === "GET") {
        requireCan(ctx, "content.view");
        return jsonResponse({ faqs: await listFaqs() });
      }
      if (method === "POST") {
        requireCan(ctx, "content.edit");
        const saved = await saveFaq(await parseBody(request));
        await audit(ctx, "faq.save", "faq", String(saved["id"] ?? ""), null, saved);
        return jsonResponse({ ok: true, faq: saved, faqs: await listFaqs() });
      }
      return methodNotAllowed();
    }
    if (resource === "faqs" && rest.length === 2) {
      const faqId = idSegment(id, "FAQs");
      if (method === "PATCH") {
        requireCan(ctx, "content.edit");
        const body = await parseBody(request);
        body["id"] = faqId;
        const before = (await listFaqs()).find((f) => Number(f["id"]) === faqId) ?? null;
        const saved = await saveFaq(body);
        await audit(ctx, "faq.update", "faq", String(faqId), before, saved);
        return jsonResponse({ ok: true, faq: saved, faqs: await listFaqs() });
      }
      if (method === "DELETE") {
        requireCan(ctx, "content.delete");
        if (!(await deleteFaq(faqId))) throw new HttpError("FAQ not found.", 404);
        await audit(ctx, "faq.delete", "faq", String(faqId), null, null);
        return jsonResponse({ ok: true, faqs: await listFaqs() });
      }
      return methodNotAllowed();
    }

    /* ------------------------------- reviews ----------------------------- */
    if (resource === "reviews" && rest.length === 1) {
      if (method === "GET") {
        requireCan(ctx, "reviews.view");
        return jsonResponse({ reviews: await listReviewsAdmin() });
      }
      if (method === "POST") {
        requireCan(ctx, "reviews.edit");
        const saved = await saveReview(await parseBody(request));
        await audit(ctx, "review.save", "review", String(saved["id"] ?? ""), null, saved);
        return jsonResponse({ ok: true, review: saved, reviews: await listReviewsAdmin() });
      }
      return methodNotAllowed();
    }
    if (resource === "reviews" && rest.length === 2) {
      const reviewId = idSegment(id, "review");
      if (method === "PATCH") {
        requireCan(ctx, "reviews.edit");
        const body = await parseBody(request);
        body["id"] = reviewId;
        const before = (await listReviewsAdmin()).find((r) => Number(r["id"]) === reviewId) ?? null;
        const saved = await saveReview(body);
        await audit(ctx, "review.update", "review", String(reviewId), before, saved);
        return jsonResponse({ ok: true, review: saved, reviews: await listReviewsAdmin() });
      }
      if (method === "DELETE") {
        requireCan(ctx, "reviews.delete");
        if (!(await deleteReview(reviewId))) throw new HttpError("Review not found.", 404);
        await audit(ctx, "review.delete", "review", String(reviewId), null, null);
        return jsonResponse({ ok: true, reviews: await listReviewsAdmin() });
      }
      return methodNotAllowed();
    }

    /* -------------------------------- brands ----------------------------- */
    if (resource === "brands" && rest.length === 1) {
      if (method === "GET") {
        requireCan(ctx, "brands.view");
        return jsonResponse({ brands: await listBrandsAdmin() });
      }
      if (method === "POST") {
        requireCan(ctx, "brands.edit");
        const input = await parseBody(request);
        const slug = str(input["slug"], "").trim();
        const before =
          (await listBrandsAdmin()).find((b) => b["slug"] === slug) ?? null;
        const brands = await saveBrand(input);
        const after = brands.find((b) => b["slug"] === slug) ?? null;
        await audit(ctx, before ? "brand.update" : "brand.create", "brand", slug, before, after);
        return jsonResponse({ ok: true, brands });
      }
      return methodNotAllowed();
    }
    if (resource === "brands" && rest.length === 2) {
      const slug = decodeURIComponent(id ?? "");
      if (method === "PATCH") {
        requireCan(ctx, "brands.edit");
        const body = await parseBody(request);
        body["slug"] = slug;
        const before = (await listBrandsAdmin()).find((b) => b["slug"] === slug) ?? null;
        if (!before) throw new HttpError("Brand not found.", 404);
        const brands = await updateBrand(slug, body);
        const after = brands.find((b) => b["slug"] === slug) ?? null;
        await audit(ctx, "brand.update", "brand", slug, before, after);
        return jsonResponse({ ok: true, brands });
      }
      if (method === "DELETE") {
        requireCan(ctx, "brands.delete");
        const before = (await listBrandsAdmin()).find((b) => b["slug"] === slug) ?? null;
        if (!(await deleteBrand(slug))) throw new HttpError("Brand not found.", 404);
        await audit(ctx, "brand.delete", "brand", slug, before, null);
        return jsonResponse({ ok: true, brands: await listBrandsAdmin() });
      }
      return methodNotAllowed();
    }

    /* ------------------------------- coupons ------------------------------ */
    if (resource === "coupons" && rest.length === 1) {
      if (method === "GET") {
        requireCan(ctx, "coupons.view");
        return jsonResponse({ coupons: await listCoupons() });
      }
      if (method === "POST") {
        requireCan(ctx, "coupons.edit");
        const saved = await saveCoupon(await parseBody(request));
        await audit(ctx, "coupon.save", "coupon", String(saved["id"] ?? ""), null, saved);
        return jsonResponse({ ok: true, coupon: saved, coupons: await listCoupons() });
      }
      return methodNotAllowed();
    }
    if (resource === "coupons" && rest.length === 2) {
      const couponId = idSegment(id, "coupon");
      if (method === "PATCH") {
        requireCan(ctx, "coupons.edit");
        const body = await parseBody(request);
        body["id"] = couponId;
        const before = (await listCoupons()).find((c) => Number(c["id"]) === couponId) ?? null;
        const saved = await saveCoupon(body);
        await audit(ctx, "coupon.update", "coupon", String(couponId), before, saved);
        return jsonResponse({ ok: true, coupon: saved, coupons: await listCoupons() });
      }
      if (method === "DELETE") {
        requireCan(ctx, "coupons.delete");
        if (!(await deleteCoupon(couponId))) throw new HttpError("Coupon not found.", 404);
        await audit(ctx, "coupon.delete", "coupon", String(couponId), null, null);
        return jsonResponse({ ok: true, coupons: await listCoupons() });
      }
      return methodNotAllowed();
    }

    /* -------------------------------- leads ------------------------------- */
    if (resource === "leads" && rest.length === 1) {
      requireCan(ctx, "leads.view");
      if (method !== "GET") return methodNotAllowed();
      const leads = await listLeads();
      return jsonResponse({
        leads,
        counts: {
          total: leads.length,
          new: leads.filter((l) => l["status"] === "new").length,
        },
      });
    }
    if (resource === "leads" && rest.length === 2) {
      const leadId = idSegment(id, "lead");
      if (method === "PATCH") {
        requireCan(ctx, "leads.edit");
        const before = (await listLeads()).find((l) => Number(l["id"]) === leadId) ?? null;
        const lead = await updateLead(leadId, await parseBody(request));
        await audit(ctx, "lead.update", "lead", String(leadId), before, lead);
        return jsonResponse({ ok: true, lead, leads: await listLeads() });
      }
      if (method === "DELETE") {
        requireCan(ctx, "leads.delete");
        if (!(await deleteLead(leadId))) throw new HttpError("Lead not found.", 404);
        await audit(ctx, "lead.delete", "lead", String(leadId), null, null);
        return jsonResponse({ ok: true, leads: await listLeads() });
      }
      return methodNotAllowed();
    }

    /* ------------------------------ ai chats ------------------------------ */
    if (resource === "ai-chats" && rest.length === 0) {
      requireCan(ctx, "settings.view");
      if (method !== "GET") return methodNotAllowed();
      const chats = await query(
        "SELECT s.*, (SELECT content FROM ai_chat_messages m WHERE m.session_id = s.id ORDER BY m.id DESC LIMIT 1) AS last_message, (SELECT COUNT(*) FROM ai_chat_messages m WHERE m.session_id = s.id) AS message_count FROM ai_chat_sessions s ORDER BY COALESCE(s.last_message_at, s.created_at) DESC LIMIT 100",
      );
      return jsonResponse({
        chats: chats.map((r) => ({
          id: Number(r["id"]),
          sessionKey: String(r["session_key"] ?? ""),
          name: String(r["user_name"] ?? ""),
          email: String(r["user_email"] ?? ""),
          phone: String(r["user_phone"] ?? ""),
          status: String(r["status"] ?? "open"),
          lastMessage: String(r["last_message"] ?? ""),
          messageCount: Number(r["message_count"] ?? 0),
          lastMessageAt: r["last_message_at"] ? String(r["last_message_at"]) : null,
        })),
      });
    }
    if (resource === "ai-chats" && rest.length === 1) {
      requireCan(ctx, "settings.view");
      const chatId = Number(rest[0]);
      if (!Number.isFinite(chatId) || chatId <= 0) throw new HttpError("Invalid chat id.", 400);
      const row = await queryOne("SELECT * FROM ai_chat_sessions WHERE id = ? LIMIT 1", [chatId]);
      if (!row) throw new HttpError("Chat not found.", 404);
      if (method === "GET") {
        const msgs = await query(
          "SELECT id, sender, content, created_at FROM ai_chat_messages WHERE session_id = ? ORDER BY id ASC LIMIT 500",
          [chatId],
        );
        return jsonResponse({
          chat: {
            id: chatId,
            name: String(row["user_name"] ?? ""),
            email: String(row["user_email"] ?? ""),
            phone: String(row["user_phone"] ?? ""),
            status: String(row["status"] ?? "open"),
            assignedAgent: row["assigned_agent"] ?? null,
            messages: msgs.map((m) => ({
              id: Number(m["id"]),
              sender: String(m["sender"] ?? "ai"),
              content: String(m["content"] ?? ""),
              createdAt: String(m["created_at"] ?? ""),
            })),
          },
        });
      }
      if (method === "POST") {
        requireCan(ctx, "settings.edit");
        const body = (await parseBody(request)) as Record<string, unknown>;
        const action = String(body["action"] ?? "message");
        if (action === "message") {
          const content = String(body["content"] ?? "").trim();
          if (!content) throw new HttpError("Message is empty.", 400);
          await getPool().execute(
            "INSERT INTO ai_chat_messages (session_id, sender, content) VALUES (?, 'agent', ?)",
            [chatId, content.slice(0, 4000)],
          );
          await getPool().execute(
            "UPDATE ai_chat_sessions SET status = 'agent', assigned_agent = ?, updated_at = CURRENT_TIMESTAMP(3), last_message_at = NOW() WHERE id = ?",
            [ctx.username, chatId],
          );
        } else if (action === "takeover") {
          await getPool().execute(
            "UPDATE ai_chat_sessions SET status = 'agent', assigned_agent = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
            [ctx.username, chatId],
          );
        } else if (action === "close") {
          await getPool().execute(
            "UPDATE ai_chat_sessions SET status = 'closed', updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
            [chatId],
          );
        } else if (action === "reopen") {
          await getPool().execute(
            "UPDATE ai_chat_sessions SET status = 'open', updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
            [chatId],
          );
        } else {
          throw new HttpError("Unknown action.", 400);
        }
        const refreshed = await queryOne("SELECT status FROM ai_chat_sessions WHERE id = ? LIMIT 1", [chatId]);
        return jsonResponse({ ok: true, status: String(refreshed?.["status"] ?? "open") });
      }
      return methodNotAllowed();
    }
    if (resource === "ai-leads" && rest.length === 0) {
      requireCan(ctx, "settings.view");
      if (method !== "GET") return methodNotAllowed();
      const rows = await query(
        "SELECT id, session_key, name, email, phone, fields, source, created_at FROM ai_leads ORDER BY id DESC LIMIT 200",
      );
      return jsonResponse({ leads: rows });
    }

    /* ------------------------------- settings ----------------------------- */
    if (resource === "settings" && rest.length === 1) {
      if (method === "GET") {
        requireCan(ctx, "settings.view");
        return jsonResponse({ settings: await listSettingsAdmin() });
      }
      if (method === "POST" || method === "PATCH") {
        requireCan(ctx, "settings.edit");
        const before = await listSettingsAdmin();
        const saved = await saveSettings(await parseBody(request), ctx.username);
        await audit(ctx, "settings.update", "settings", "all", before, saved);
        return jsonResponse({ ok: true, settings: saved });
      }
      return methodNotAllowed();
    }

    /* -------------------------------- users ------------------------------- */
    if (resource === "users" && rest.length === 1) {
      if (method === "GET") {
        requireCan(ctx, "customers.view");
        return jsonResponse({ users: await listUsers() });
      }
      if (method === "POST") {
        requireCan(ctx, "customers.edit");
        const user = await createUser(await parseBody(request));
        await audit(ctx, "customer.create", "user", String(user.id), null, user);
        return jsonResponse({ user }, 201);
      }
      return methodNotAllowed();
    }
    if (resource === "users" && rest.length === 2) {
      const userId = idSegment(id, "user");
      if (method === "PATCH") {
        requireCan(ctx, "customers.edit");
        const before = (await listUsers()).find((u) => u.id === userId) ?? null;
        const user = await updateUser(userId, await parseBody(request));
        if (!user) throw new HttpError("User not found.", 404);
        await audit(ctx, "customer.update", "user", String(userId), before, user);
        return jsonResponse({ user });
      }
      if (method === "DELETE") {
        requireCan(ctx, "customers.delete");
        if (!(await deleteUser(userId))) throw new HttpError("User not found.", 404);
        await audit(ctx, "customer.delete", "user", String(userId), null, null);
        return jsonResponse({ ok: true });
      }
      return methodNotAllowed();
    }

    return errorResponse("Not found.", 404);
  } catch (error) {
    if (error instanceof HttpError) {
      return errorResponse(error.message, error.status, error.extra);
    }
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    console.error("[admin-api]", method, url.pathname, message);
    return errorResponse(message || "Unexpected server error.", 500);
  }
}
