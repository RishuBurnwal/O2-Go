/**
 * Server-side data layer for admin content, CRM, fulfilment, finance and
 * dashboard modules. Mirrors the production PHP API (public/api/index.php).
 */
import {
  affected,
  fail,
  findOrderRow,
  getOrder,
  getPool,
  hasOwn,
  insertId,
  listOrders,
  num,
  parseJsonObject,
  query,
  queryOne,
  str,
  translateDbError,
  type Param,
  type Row,
} from "./db.server";
import { auditLog } from "./admin-auth.server";

/* -------------------------------- blog posts ------------------------------ */

export async function listPosts(): Promise<Row[]> {
  const rows = await query(
    "SELECT * FROM posts ORDER BY COALESCE(published_at, updated_at) DESC, id DESC",
  );
  return rows.map((r) => ({
    id: Number(r["id"]),
    slug: str(r["slug"], ""),
    title: str(r["title"], ""),
    category: str(r["category"], ""),
    excerpt: str(r["excerpt"], ""),
    body: str(r["body"], ""),
    image: str(r["image"], ""),
    readMinutes: Number(r["read_minutes"] ?? 5),
    status: str(r["status"], "draft"),
    publishedAt: r["published_at"] ? str(r["published_at"], "") : null,
    seoTitle: str(r["seo_title"], ""),
    seoDescription: str(r["seo_description"], ""),
    updatedAt: str(r["updated_at"], ""),
  }));
}

function fieldStr(input: Record<string, unknown>, key: string, fallback: string): string {
  return hasOwn(input, key) ? str(input[key], fallback) : fallback;
}

export async function savePost(input: Record<string, unknown>): Promise<Row> {
  const id = Math.trunc(num(input["id"], 0));
  const existing = id > 0 ? await queryOne("SELECT * FROM posts WHERE id = ? LIMIT 1", [id]) : undefined;
  if (id > 0 && !existing) fail("Post not found.", 404);
  const slug = fieldStr(input, "slug", str(existing?.["slug"], "")).trim();
  const title = fieldStr(input, "title", str(existing?.["title"], "")).trim();
  if (!slug || !title) fail("Slug and title are required.", 400);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    fail("Slug must be lowercase words separated by hyphens.", 400);
  }
  const status = fieldStr(input, "status", str(existing?.["status"], "draft"));
  if (!["draft", "published", "archived"].includes(status)) fail("Invalid post status.", 400);
  let publishedAt: string | null = existing?.["published_at"] ? str(existing["published_at"], "") : null;
  if (status === "published" && !publishedAt) {
    publishedAt = new Date().toISOString().slice(0, 19).replace("T", " ");
  }
  const data = {
    slug,
    title,
    category: fieldStr(input, "category", str(existing?.["category"], "")),
    excerpt: fieldStr(input, "excerpt", str(existing?.["excerpt"], "")),
    body: fieldStr(input, "body", str(existing?.["body"], "")),
    image: fieldStr(input, "image", str(existing?.["image"], "")),
    read_minutes: hasOwn(input, "readMinutes")
      ? Math.max(1, Math.trunc(num(input["readMinutes"], 5)))
      : Number(existing?.["read_minutes"] ?? 5),
    status,
    published_at: publishedAt,
    seo_title: fieldStr(input, "seoTitle", str(existing?.["seo_title"], "")),
    seo_description: fieldStr(input, "seoDescription", str(existing?.["seo_description"], "")),
  };
  let savedId = id;
  try {
    if (existing) {
      await getPool().execute(
        `UPDATE posts SET slug = ?, title = ?, category = ?, excerpt = ?, body = ?, image = ?,
           read_minutes = ?, status = ?, published_at = ?, seo_title = ?, seo_description = ? WHERE id = ?`,
        [
          data.slug,
          data.title,
          data.category,
          data.excerpt,
          data.body,
          data.image,
          data.read_minutes,
          data.status,
          data.published_at,
          data.seo_title,
          data.seo_description,
          id,
        ],
      );
    } else {
      const [result] = await getPool().execute(
        `INSERT INTO posts (slug, title, category, excerpt, body, image, read_minutes, status, published_at, seo_title, seo_description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.slug,
          data.title,
          data.category,
          data.excerpt,
          data.body,
          data.image,
          data.read_minutes,
          data.status,
          data.published_at,
          data.seo_title,
          data.seo_description,
        ],
      );
      savedId = insertId(result);
    }
  } catch (error) {
    translateDbError(error, "A post with that slug already exists.");
  }
  const saved = (await listPosts()).find((p) => Number(p["id"]) === savedId);
  return saved ?? { id: savedId, ...data };
}

export async function deletePost(id: number): Promise<boolean> {
  const [result] = await getPool().execute("DELETE FROM posts WHERE id = ?", [id]);
  return affected(result) > 0;
}

/* ---------------------------------- FAQs ---------------------------------- */

export async function listFaqs(): Promise<Row[]> {
  const rows = await query("SELECT * FROM faqs ORDER BY position, id");
  return rows.map((r) => ({
    id: Number(r["id"]),
    productSlug: r["product_slug"] ? str(r["product_slug"], "") : null,
    question: str(r["question"], ""),
    answer: str(r["answer"], ""),
    position: Number(r["position"] ?? 0),
    isPublished: Number(r["is_published"] ?? 1) === 1,
  }));
}

export async function saveFaq(input: Record<string, unknown>): Promise<Row> {
  const id = Math.trunc(num(input["id"], 0));
  const existing = id > 0 ? await queryOne("SELECT * FROM faqs WHERE id = ? LIMIT 1", [id]) : undefined;
  if (id > 0 && !existing) fail("FAQ not found.", 404);
  const question = fieldStr(input, "question", str(existing?.["question"], "")).trim();
  const answer = fieldStr(input, "answer", str(existing?.["answer"], "")).trim();
  if (!question || !answer) fail("Question and answer are required.", 400);
  let productSlug: string | null = hasOwn(input, "productSlug")
    ? str(input["productSlug"], "") || null
    : existing?.["product_slug"]
      ? str(existing["product_slug"], "")
      : null;
  if (productSlug === "") productSlug = null;
  let position = hasOwn(input, "position")
    ? Math.trunc(num(input["position"], 0))
    : Number(existing?.["position"] ?? 0);
  const published = hasOwn(input, "isPublished")
    ? input["isPublished"]
      ? 1
      : 0
    : Number(existing?.["is_published"] ?? 1);
  let savedId = id;
  if (existing) {
    await getPool().execute(
      "UPDATE faqs SET product_slug = ?, question = ?, answer = ?, position = ?, is_published = ? WHERE id = ?",
      [productSlug, question, answer, position, published, id],
    );
  } else {
    if (!position) {
      const next = await queryOne("SELECT COALESCE(MAX(position), -1) + 1 AS next FROM faqs");
      position = Number(next?.["next"] ?? 0);
    }
    const [result] = await getPool().execute(
      "INSERT INTO faqs (product_slug, question, answer, position, is_published) VALUES (?, ?, ?, ?, ?)",
      [productSlug, question, answer, position, published],
    );
    savedId = insertId(result);
  }
  return (await listFaqs()).find((f) => Number(f["id"]) === savedId) ?? { id: savedId };
}

export async function deleteFaq(id: number): Promise<boolean> {
  const [result] = await getPool().execute("DELETE FROM faqs WHERE id = ?", [id]);
  return affected(result) > 0;
}

/* --------------------------------- reviews -------------------------------- */

export async function listReviewsAdmin(): Promise<Row[]> {
  const rows = await query("SELECT * FROM reviews ORDER BY created_at DESC, id DESC");
  return rows.map((r) => ({
    id: Number(r["id"]),
    productSlug: r["product_slug"] ? str(r["product_slug"], "") : null,
    authorName: str(r["author_name"], ""),
    city: str(r["city"], ""),
    rating: Number(r["rating"] ?? 5),
    title: str(r["title"], ""),
    body: str(r["body"], ""),
    status: str(r["status"], "pending"),
    isVerified: Number(r["is_verified"] ?? 0) === 1,
    createdAt: str(r["created_at"], ""),
  }));
}

export async function saveReview(input: Record<string, unknown>): Promise<Row> {
  const id = Math.trunc(num(input["id"], 0));
  const existing = id > 0 ? await queryOne("SELECT * FROM reviews WHERE id = ? LIMIT 1", [id]) : undefined;
  if (id > 0 && !existing) fail("Review not found.", 404);
  const author = fieldStr(input, "authorName", str(existing?.["author_name"], "")).trim();
  const body = fieldStr(input, "body", str(existing?.["body"], "")).trim();
  if (!author || !body) fail("Author and review text are required.", 400);
  const status = fieldStr(input, "status", str(existing?.["status"], "pending"));
  if (!["pending", "published", "hidden"].includes(status)) fail("Invalid review status.", 400);
  let productSlug: string | null = hasOwn(input, "productSlug")
    ? str(input["productSlug"], "") || null
    : existing?.["product_slug"]
      ? str(existing["product_slug"], "")
      : null;
  if (productSlug === "") productSlug = null;
  const data = {
    product_slug: productSlug,
    author_name: author,
    city: fieldStr(input, "city", str(existing?.["city"], "")),
    rating: Math.max(
      1,
      Math.min(
        5,
        hasOwn(input, "rating") ? Math.trunc(num(input["rating"], 5)) : Number(existing?.["rating"] ?? 5),
      ),
    ),
    title: fieldStr(input, "title", str(existing?.["title"], "")),
    body,
    status,
    is_verified: hasOwn(input, "isVerified")
      ? input["isVerified"]
        ? 1
        : 0
      : Number(existing?.["is_verified"] ?? 0),
  };
  let savedId = id;
  if (existing) {
    await getPool().execute(
      `UPDATE reviews SET product_slug = ?, author_name = ?, city = ?, rating = ?, title = ?, body = ?, status = ?, is_verified = ?,
         published_at = CASE WHEN ? = 'published' AND published_at IS NULL THEN NOW() ELSE published_at END WHERE id = ?`,
      [
        data.product_slug,
        data.author_name,
        data.city,
        data.rating,
        data.title,
        data.body,
        data.status,
        data.is_verified,
        data.status,
        id,
      ],
    );
  } else {
    const [result] = await getPool().execute(
      `INSERT INTO reviews (product_slug, author_name, city, rating, title, body, status, is_verified, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, IF(? = 'published', NOW(), NULL))`,
      [
        data.product_slug,
        data.author_name,
        data.city,
        data.rating,
        data.title,
        data.body,
        data.status,
        data.is_verified,
        data.status,
      ],
    );
    savedId = insertId(result);
  }
  return (await listReviewsAdmin()).find((r) => Number(r["id"]) === savedId) ?? { id: savedId };
}

export async function deleteReview(id: number): Promise<boolean> {
  const [result] = await getPool().execute("DELETE FROM reviews WHERE id = ?", [id]);
  return affected(result) > 0;
}

/* ---------------------------------- brands -------------------------------- */

export async function listBrandsAdmin(): Promise<Row[]> {
  const rows = await query("SELECT * FROM brands ORDER BY position, name");
  return rows.map((r) => ({
    id: Number(r["id"]),
    slug: str(r["slug"], ""),
    name: str(r["name"], ""),
    line: str(r["line"], ""),
    about: str(r["about"], ""),
    founded: str(r["founded"], ""),
    flagship: str(r["flagship"], ""),
    logo: str(r["logo"], ""),
    position: Number(r["position"] ?? 0),
    isPublished: Number(r["is_published"] ?? 1) === 1,
  }));
}

export async function saveBrand(input: Record<string, unknown>): Promise<Row[]> {
  const slug = str(input["slug"], "").trim();
  const name = str(input["name"], "").trim();
  if (!slug || !name) fail("Slug and name are required.", 400);
  const before = (await listBrandsAdmin()).find((b) => b["slug"] === slug) ?? null;
  try {
    await getPool().execute(
      `INSERT INTO brands (slug, name, line, about, founded, flagship, logo, position, is_published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), line = VALUES(line), about = VALUES(about),
         founded = VALUES(founded), flagship = VALUES(flagship), logo = VALUES(logo),
         position = VALUES(position), is_published = VALUES(is_published)`,
      [
        slug,
        name,
        str(input["line"], ""),
        str(input["about"], ""),
        str(input["founded"], ""),
        str(input["flagship"], ""),
        str(input["logo"], ""),
        Math.trunc(num(input["position"], 0)),
        hasOwn(input, "isPublished") ? (input["isPublished"] ? 1 : 0) : before ? 1 : 1,
      ],
    );
  } catch (error) {
    translateDbError(error, "Could not save brand.");
  }
  return listBrandsAdmin();
}

export async function updateBrand(slug: string, input: Record<string, unknown>): Promise<Row[]> {
  const current = (await listBrandsAdmin()).find((b) => b["slug"] === slug);
  if (!current) fail("Brand not found.", 404);
  await getPool().execute(
    `UPDATE brands SET name = ?, line = ?, about = ?, founded = ?, flagship = ?, logo = ?, position = ?, is_published = ? WHERE slug = ?`,
    [
      str(input["name"], str(current["name"], "")),
      str(input["line"], str(current["line"], "")),
      str(input["about"], str(current["about"], "")),
      str(input["founded"], str(current["founded"], "")),
      str(input["flagship"], str(current["flagship"], "")),
      str(input["logo"], str(current["logo"], "")),
      hasOwn(input, "position") ? Math.trunc(num(input["position"], 0)) : Number(current["position"] ?? 0),
      hasOwn(input, "isPublished")
        ? input["isPublished"]
          ? 1
          : 0
        : current["isPublished"]
          ? 1
          : 0,
      slug,
    ],
  );
  return listBrandsAdmin();
}

export async function deleteBrand(slug: string): Promise<boolean> {
  try {
    const [result] = await getPool().execute("DELETE FROM brands WHERE slug = ?", [slug]);
    return affected(result) > 0;
  } catch (error) {
    const code = (error as { code?: string } | undefined)?.code;
    if (code === "ER_ROW_IS_REFERENCED_2" || code === "ER_ROW_IS_REFERENCED") {
      fail("Cannot delete a brand that still has products.", 409);
    }
    translateDbError(error);
  }
}

/* --------------------------------- coupons -------------------------------- */

export async function listCoupons(): Promise<Row[]> {
  const rows = await query("SELECT * FROM coupons ORDER BY created_at DESC, id DESC");
  return rows.map((r) => ({
    id: Number(r["id"]),
    code: str(r["code"], ""),
    kind: str(r["kind"], "percent"),
    value: Number(r["value"] ?? 0),
    minSubtotalCents: Number(r["min_subtotal_cents"] ?? 0),
    maxDiscountCents:
      r["max_discount_cents"] !== null && r["max_discount_cents"] !== undefined
        ? Number(r["max_discount_cents"])
        : null,
    startsAt: r["starts_at"] ? str(r["starts_at"], "") : null,
    endsAt: r["ends_at"] ? str(r["ends_at"], "") : null,
    usageLimit:
      r["usage_limit"] !== null && r["usage_limit"] !== undefined ? Number(r["usage_limit"]) : null,
    usedCount: Number(r["used_count"] ?? 0),
    isActive: Number(r["is_active"] ?? 1) === 1,
  }));
}

function normalizeDateTime(value: unknown): string | null {
  const raw = str(value, "").trim();
  if (!raw) return null;
  return raw.replace("T", " ").slice(0, 19);
}

export async function saveCoupon(input: Record<string, unknown>): Promise<Row> {
  const id = Math.trunc(num(input["id"], 0));
  const existing = id > 0 ? await queryOne("SELECT * FROM coupons WHERE id = ? LIMIT 1", [id]) : undefined;
  if (id > 0 && !existing) fail("Coupon not found.", 404);
  const code = fieldStr(input, "code", str(existing?.["code"], "")).trim().toUpperCase();
  if (!code) fail("Coupon code is required.", 400);
  const kind = fieldStr(input, "kind", str(existing?.["kind"], "percent"));
  if (!["percent", "fixed"].includes(kind)) fail("Invalid coupon kind.", 400);
  const data = {
    code,
    kind,
    value: hasOwn(input, "value") ? num(input["value"], 0) : Number(existing?.["value"] ?? 0),
    min_subtotal_cents: hasOwn(input, "minSubtotalCents")
      ? Math.max(0, Math.trunc(num(input["minSubtotalCents"], 0)))
      : Number(existing?.["min_subtotal_cents"] ?? 0),
    max_discount_cents: hasOwn(input, "maxDiscountCents")
      ? input["maxDiscountCents"] === null || input["maxDiscountCents"] === ""
        ? null
        : Math.max(0, Math.trunc(num(input["maxDiscountCents"], 0)))
      : existing?.["max_discount_cents"] !== null && existing?.["max_discount_cents"] !== undefined
        ? Number(existing["max_discount_cents"])
        : null,
    starts_at: hasOwn(input, "startsAt")
      ? normalizeDateTime(input["startsAt"])
      : existing?.["starts_at"]
        ? str(existing["starts_at"], "")
        : null,
    ends_at: hasOwn(input, "endsAt")
      ? normalizeDateTime(input["endsAt"])
      : existing?.["ends_at"]
        ? str(existing["ends_at"], "")
        : null,
    usage_limit: hasOwn(input, "usageLimit")
      ? input["usageLimit"] === null || input["usageLimit"] === ""
        ? null
        : Math.max(1, Math.trunc(num(input["usageLimit"], 1)))
      : existing?.["usage_limit"] !== null && existing?.["usage_limit"] !== undefined
        ? Number(existing["usage_limit"])
        : null,
    is_active: hasOwn(input, "isActive")
      ? input["isActive"]
        ? 1
        : 0
      : Number(existing?.["is_active"] ?? 1),
  };
  let savedId = id;
  try {
    if (existing) {
      await getPool().execute(
        `UPDATE coupons SET code = ?, kind = ?, value = ?, min_subtotal_cents = ?, max_discount_cents = ?,
           starts_at = ?, ends_at = ?, usage_limit = ?, is_active = ? WHERE id = ?`,
        [
          data.code,
          data.kind,
          data.value,
          data.min_subtotal_cents,
          data.max_discount_cents,
          data.starts_at,
          data.ends_at,
          data.usage_limit,
          data.is_active,
          id,
        ],
      );
    } else {
      const [result] = await getPool().execute(
        `INSERT INTO coupons (code, kind, value, min_subtotal_cents, max_discount_cents, starts_at, ends_at, usage_limit, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.code,
          data.kind,
          data.value,
          data.min_subtotal_cents,
          data.max_discount_cents,
          data.starts_at,
          data.ends_at,
          data.usage_limit,
          data.is_active,
        ],
      );
      savedId = insertId(result);
    }
  } catch (error) {
    translateDbError(error, "A coupon with that code already exists.");
  }
  return (await listCoupons()).find((c) => Number(c["id"]) === savedId) ?? { id: savedId, ...data };
}

export async function deleteCoupon(id: number): Promise<boolean> {
  const [result] = await getPool().execute("DELETE FROM coupons WHERE id = ?", [id]);
  return affected(result) > 0;
}

/* ---------------------------------- leads --------------------------------- */

export async function listLeads(): Promise<Row[]> {
  const rows = await query("SELECT * FROM leads ORDER BY created_at DESC, id DESC");
  return rows.map((r) => ({
    id: Number(r["id"]),
    name: str(r["name"], ""),
    email: str(r["email"], ""),
    phone: str(r["phone"], ""),
    contactPreference: str(r["contact_preference"], ""),
    topic: str(r["topic"], ""),
    message: str(r["message"], ""),
    productSlug: r["product_slug"] ? str(r["product_slug"], "") : null,
    pagePath: str(r["page_path"], ""),
    source: str(r["source"], ""),
    status: str(r["status"], "new"),
    assignee: str(r["assignee"], ""),
    nextFollowUpAt: r["next_follow_up_at"] ? str(r["next_follow_up_at"], "") : null,
    linkedOrderReference: str(r["linked_order_reference"], ""),
    createdAt: str(r["created_at"], ""),
  }));
}

export async function updateLead(id: number, input: Record<string, unknown>): Promise<Row> {
  const existing = await queryOne("SELECT * FROM leads WHERE id = ? LIMIT 1", [id]);
  if (!existing) fail("Lead not found.", 404);
  const status = fieldStr(input, "status", str(existing["status"], "new"));
  if (!["new", "contacted", "qualified", "follow_up", "won", "lost"].includes(status)) {
    fail("Invalid lead status.", 400);
  }
  const assignee = hasOwn(input, "assignee")
    ? str(input["assignee"], str(existing["assignee"], ""))
    : str(existing["assignee"], "");
  const followUp = hasOwn(input, "nextFollowUpAt")
    ? normalizeDateTime(input["nextFollowUpAt"])
    : existing["next_follow_up_at"]
      ? str(existing["next_follow_up_at"], "")
      : null;
  await getPool().execute(
    "UPDATE leads SET status = ?, assignee = ?, next_follow_up_at = ? WHERE id = ?",
    [status, assignee, followUp, id],
  );
  return (await listLeads()).find((l) => Number(l["id"]) === id) ?? { id };
}

export async function deleteLead(id: number): Promise<boolean> {
  const [result] = await getPool().execute("DELETE FROM leads WHERE id = ?", [id]);
  return affected(result) > 0;
}

/* --------------------------------- settings ------------------------------- */

export async function listSettingsAdmin(): Promise<Row[]> {
  const rows = await query("SELECT * FROM settings ORDER BY `key`");
  return rows.map((r) => {
    const raw = str(r["value"], "");
    let value: unknown = null;
    try {
      value = raw ? (JSON.parse(raw) as unknown) : null;
    } catch {
      value = raw;
    }
    return {
      key: str(r["key"], ""),
      value,
      raw,
      updatedAt: str(r["updated_at"], ""),
    };
  });
}

export async function saveSettings(input: Record<string, unknown>, actor: string): Promise<Row[]> {
  const items = Array.isArray(input["items"]) ? (input["items"] as unknown[]) : null;
  if (items === null) fail("Provide items: [{key, value}].", 400);
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    for (const raw of items) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as Record<string, unknown>;
      const key = str(item["key"], "");
      if (!key) continue;
      const value = hasOwn(item, "raw")
        ? str(item["raw"], "")
        : JSON.stringify(item["value"] ?? null);
      await conn.execute(
        "INSERT INTO settings (`key`, `value`, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`), updated_by = VALUES(updated_by)",
        [key, value, actor],
      );
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    translateDbError(error, "Could not save settings.");
  } finally {
    conn.release();
  }
  return listSettingsAdmin();
}

/* ---------------------------- rx review workflow -------------------------- */

const RX_FILTER_STATUSES = [
  "not_required",
  "pending",
  "approved",
  "rejected",
  "needs_clarification",
  "expired",
  "revoked",
];

function rxCaseFromRow(row: Row, docs: Row[]): Row {
  return {
    id: Number(row["id"]),
    orderId: Number(row["order_id"]),
    orderItemId:
      row["order_item_id"] !== null && row["order_item_id"] !== undefined
        ? Number(row["order_item_id"])
        : null,
    status: str(row["status"], "pending"),
    reviewer: str(row["reviewer"], ""),
    decisionReason: str(row["decision_reason"], ""),
    submittedAt: row["submitted_at"] ? str(row["submitted_at"], "") : null,
    decidedAt: row["decided_at"] ? str(row["decided_at"], "") : null,
    expiresAt: row["expires_at"] ? str(row["expires_at"], "") : null,
    createdAt: str(row["created_at"], ""),
    updatedAt: str(row["updated_at"], ""),
    orderReference: str(row["order_reference"], ""),
    customerName: str(row["customer_name"], ""),
    customerEmail: str(row["customer_email"], ""),
    orderStatus: str(row["order_status"], ""),
    orderRxStatus: str(row["order_rx_status"], ""),
    documents: docs
      .filter((d) => Number(d["rx_case_id"]) === Number(row["id"]))
      .map((d) => ({
        id: Number(d["id"]),
        originalName: str(d["original_name"], ""),
        mimeType: str(d["mime_type"], ""),
        sizeBytes: Number(d["size_bytes"] ?? 0),
        scanStatus: str(d["scan_status"], "pending"),
        uploadedAt: str(d["uploaded_at"], ""),
      })),
  };
}

export async function listRxCases(status = "all"): Promise<Row[]> {
  let sql =
    "SELECT c.*, o.reference AS order_reference, o.customer_name, o.customer_email, o.status AS order_status, o.rx_status AS order_rx_status FROM rx_cases c JOIN orders o ON o.id = c.order_id";
  const params: Param[] = [];
  if (status && status !== "all") {
    sql += " WHERE c.status = ?";
    params.push(status);
  }
  sql += " ORDER BY c.id DESC LIMIT 200";
  const rows = await query(sql, params);
  const docs = await query("SELECT * FROM rx_documents ORDER BY id");
  return rows.map((row) => rxCaseFromRow(row, docs));
}

export async function getRxCase(id: number): Promise<Row | null> {
  const row = await queryOne(
    "SELECT c.*, o.reference AS order_reference, o.customer_name, o.customer_email, o.status AS order_status, o.rx_status AS order_rx_status FROM rx_cases c JOIN orders o ON o.id = c.order_id WHERE c.id = ? LIMIT 1",
    [id],
  );
  if (!row) return null;
  const docs = await query("SELECT * FROM rx_documents WHERE rx_case_id = ? ORDER BY id", [id]);
  return rxCaseFromRow(row, docs);
}

export async function decideRxCase(
  id: number,
  status: string,
  reason: string,
  reviewer: string,
): Promise<Row> {
  if (!RX_FILTER_STATUSES.includes(status)) fail("Invalid prescription status.", 400);
  if (status === "pending" || status === "not_required") {
    fail("Choose an approval decision.", 400);
  }
  const before = await getRxCase(id);
  if (!before) fail("Prescription case not found.", 404);
  await getPool().execute(
    "UPDATE rx_cases SET status = ?, decision_reason = ?, reviewer = ?, decided_at = NOW(), updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
    [status, reason.slice(0, 500), reviewer, id],
  );
  await getPool().execute("UPDATE orders SET rx_status = ? WHERE id = ?", [
    status,
    Number(before["orderId"]),
  ]);
  const after = await getRxCase(id);
  await auditLog(reviewer, "rx.decide", "rx_case", String(id), before, after);
  return after ?? {};
}

/* -------------------------------- shipments ------------------------------- */

export async function listShipments(orderId = 0): Promise<Row[]> {
  let sql =
    "SELECT s.*, o.reference AS order_reference FROM shipments s JOIN orders o ON o.id = s.order_id";
  const params: Param[] = [];
  if (orderId > 0) {
    sql += " WHERE s.order_id = ?";
    params.push(orderId);
  }
  sql += " ORDER BY s.id DESC LIMIT 200";
  const rows = await query(sql, params);
  return rows.map((r) => ({
    id: Number(r["id"]),
    orderId: Number(r["order_id"]),
    orderReference: str(r["order_reference"], ""),
    carrier: str(r["carrier"], ""),
    trackingNumber: r["tracking_number"] !== null && r["tracking_number"] !== undefined ? str(r["tracking_number"], "") : "",
    supplierRef: str(r["supplier_ref"], ""),
    status: str(r["status"], "pending"),
    shippedAt: r["shipped_at"] ? str(r["shipped_at"], "") : null,
    deliveredAt: r["delivered_at"] ? str(r["delivered_at"], "") : null,
    createdBy: str(r["created_by"], ""),
    createdAt: str(r["created_at"], ""),
  }));
}

export async function saveShipment(input: Record<string, unknown>, actor: string): Promise<Row> {
  const id = Math.trunc(num(input["id"], 0));
  let before: Row | undefined;
  if (id > 0) {
    before = await queryOne("SELECT * FROM shipments WHERE id = ? LIMIT 1", [id]);
    if (!before) fail("Shipment not found.", 404);
  }
  const orderLookup = before
    ? String(before["order_id"])
    : str(input["orderId"], "").trim() || str(input["reference"], "").trim();
  const order = await findOrderRow(orderLookup);
  if (!order) fail("Order not found.", 404);
  const orderId = Number(order["id"]);

  const carrier = str(input["carrier"], before ? str(before["carrier"], "") : "").trim();
  const tracking = str(
    input["trackingNumber"],
    before ? str(before["tracking_number"], "") : "",
  ).trim();
  const status = str(input["status"], before ? str(before["status"], "pending") : "pending");
  if (!["pending", "shipped", "delivered", "returned"].includes(status)) {
    fail("Invalid shipment status.", 400);
  }
  // Rx hard gate: a prescription-only order cannot be shipped until its Rx case is approved.
  const rxStatus = str(order["rx_status"], "pending");
  if (!["approved", "not_required"].includes(rxStatus) && status !== "returned") {
    fail("Prescription approval is required before this order can be shipped.", 409);
  }
  let shippedAt = normalizeDateTime(input["shippedAt"]);
  let deliveredAt = normalizeDateTime(input["deliveredAt"]);
  if (status === "shipped" && !shippedAt) {
    shippedAt = new Date().toISOString().slice(0, 19).replace("T", " ");
  }
  if (status === "delivered" && !deliveredAt) {
    deliveredAt = new Date().toISOString().slice(0, 19).replace("T", " ");
  }
  const supplierRef = str(
    input["supplierRef"],
    before ? str(before["supplier_ref"], "") : "",
  ).slice(0, 120);
  let shipmentId = id;
  try {
    if (before) {
      await getPool().execute(
        "UPDATE shipments SET carrier = ?, tracking_number = ?, supplier_ref = ?, status = ?, shipped_at = ?, delivered_at = ? WHERE id = ?",
        [
          carrier.slice(0, 80),
          tracking !== "" ? tracking.slice(0, 120) : null,
          supplierRef,
          status,
          shippedAt,
          deliveredAt,
          id,
        ],
      );
    } else {
      const [result] = await getPool().execute(
        "INSERT INTO shipments (order_id, carrier, tracking_number, supplier_ref, status, shipped_at, delivered_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [
          orderId,
          carrier.slice(0, 80),
          tracking !== "" ? tracking.slice(0, 120) : null,
          supplierRef,
          status,
          shippedAt,
          deliveredAt,
          actor,
        ],
      );
      shipmentId = insertId(result);
    }
  } catch (error) {
    translateDbError(error, "That tracking number is already assigned to another shipment.");
  }
  const fulfillment = status === "pending" ? "processing" : status;
  await getPool().execute(
    "UPDATE orders SET fulfillment_status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
    [fulfillment, orderId],
  );
  const after = (await listShipments(orderId)).find((s) => Number(s["id"]) === shipmentId);
  await auditLog(
    actor,
    before ? "shipment.update" : "shipment.create",
    "shipment",
    String(shipmentId),
    before ?? null,
    after ?? null,
  );
  return after ?? {};
}

export async function deleteShipment(id: number, actor: string): Promise<boolean> {
  const before = await queryOne("SELECT * FROM shipments WHERE id = ? LIMIT 1", [id]);
  if (!before) return false;
  await getPool().execute("DELETE FROM shipments WHERE id = ?", [id]);
  await auditLog(actor, "shipment.delete", "shipment", String(id), before, null);
  return true;
}

/* --------------------------------- refunds -------------------------------- */

export async function listRefunds(orderId = 0): Promise<Row[]> {
  let sql =
    "SELECT r.*, o.reference AS order_reference, o.customer_email FROM refunds r JOIN orders o ON o.id = r.order_id";
  const params: Param[] = [];
  if (orderId > 0) {
    sql += " WHERE r.order_id = ?";
    params.push(orderId);
  }
  sql += " ORDER BY r.id DESC LIMIT 200";
  const rows = await query(sql, params);
  return rows.map((r) => ({
    id: Number(r["id"]),
    orderId: Number(r["order_id"]),
    orderReference: str(r["order_reference"], ""),
    customerEmail: str(r["customer_email"], ""),
    amountCents: Number(r["amount_cents"] ?? 0),
    reason: str(r["reason"], ""),
    providerRefundId:
      r["provider_refund_id"] !== null && r["provider_refund_id"] !== undefined
        ? str(r["provider_refund_id"], "")
        : "",
    status: str(r["status"], "pending"),
    createdBy: str(r["created_by"], ""),
    createdAt: str(r["created_at"], ""),
    completedAt: r["completed_at"] ? str(r["completed_at"], "") : null,
  }));
}

export async function saveRefund(input: Record<string, unknown>, actor: string): Promise<Row> {
  const id = Math.trunc(num(input["id"], 0));
  let before: Row | undefined;
  if (id > 0) {
    before = await queryOne("SELECT * FROM refunds WHERE id = ? LIMIT 1", [id]);
    if (!before) fail("Refund not found.", 404);
  }
  const lookup = before
    ? String(before["order_id"])
    : str(input["orderId"], "").trim() || str(input["reference"], "").trim();
  const order = await findOrderRow(lookup);
  if (!order) fail("Order not found.", 404);
  const orderId = Number(order["id"]);
  const amountCents = hasOwn(input, "amountCents")
    ? Math.trunc(num(input["amountCents"], 0))
    : before
      ? Number(before["amount_cents"] ?? 0)
      : Number(order["total_cents"] ?? 0);
  if (amountCents <= 0) fail("Refund amount must be greater than zero.", 400);
  const status = str(input["status"], before ? str(before["status"], "pending") : "pending");
  if (!["pending", "approved", "completed", "failed"].includes(status)) {
    fail("Invalid refund status.", 400);
  }
  const reason = str(input["reason"], before ? str(before["reason"], "") : "").trim().slice(0, 500);
  const providerRef = str(
    input["providerRefundId"],
    before ? str(before["provider_refund_id"], "") : "",
  ).trim();

  const sumRow = await queryOne(
    "SELECT COALESCE(SUM(amount_cents), 0) AS total FROM refunds WHERE order_id = ? AND status = 'completed' AND id <> ?",
    [orderId, id],
  );
  const alreadyRefunded = Number(sumRow?.["total"] ?? 0);
  if (status === "completed" && alreadyRefunded + amountCents > Number(order["total_cents"] ?? 0)) {
    fail("Refund total would exceed the order total.", 400);
  }
  let refundId = id;
  try {
    if (before) {
      await getPool().execute(
        "UPDATE refunds SET amount_cents = ?, reason = ?, provider_refund_id = ?, status = ?, completed_at = ? WHERE id = ?",
        [
          amountCents,
          reason,
          providerRef !== "" ? providerRef.slice(0, 120) : null,
          status,
          status === "completed"
            ? before["completed_at"]
              ? str(before["completed_at"], "")
              : new Date().toISOString().slice(0, 19).replace("T", " ")
            : null,
          id,
        ],
      );
    } else {
      const [result] = await getPool().execute(
        "INSERT INTO refunds (order_id, amount_cents, reason, provider_refund_id, status, created_by, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          orderId,
          amountCents,
          reason,
          providerRef !== "" ? providerRef.slice(0, 120) : null,
          status,
          actor,
          status === "completed" ? new Date().toISOString().slice(0, 19).replace("T", " ") : null,
        ],
      );
      refundId = insertId(result);
    }
  } catch (error) {
    translateDbError(error, "That provider refund id is already recorded.");
  }
  const totalRow = await queryOne(
    "SELECT COALESCE(SUM(amount_cents), 0) AS total FROM refunds WHERE order_id = ? AND status = 'completed'",
    [orderId],
  );
  const refundedTotal = Number(totalRow?.["total"] ?? 0);
  const orderTotal = Number(order["total_cents"] ?? 0);
  if (refundedTotal > 0) {
    const paymentStatus = refundedTotal >= orderTotal ? "refunded" : "partial_refund";
    await getPool().execute(
      "UPDATE orders SET payment_status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
      [paymentStatus, orderId],
    );
  }
  const after = (await listRefunds(orderId)).find((r) => Number(r["id"]) === refundId);
  await auditLog(
    actor,
    before ? "refund.update" : "refund.create",
    "refund",
    String(refundId),
    before ?? null,
    after ?? null,
  );
  return after ?? {};
}

/* ----------------------------- reconciliation ----------------------------- */

export async function recordReconciliation(
  input: Record<string, unknown>,
  actor: string,
): Promise<Row> {
  const lookup = str(input["orderId"], "").trim() || str(input["reference"], "").trim();
  const order = await findOrderRow(lookup);
  if (!order) fail("Order not found.", 404);
  const orderId = Number(order["id"]);
  const bankRef = str(input["bankReference"], "").trim();
  if (!bankRef) fail("Bank reference is required.", 400);
  const amountCents = hasOwn(input, "amountCents")
    ? Math.trunc(num(input["amountCents"], 0))
    : Number(order["total_cents"] ?? 0);
  if (amountCents <= 0) fail("Amount must be greater than zero.", 400);
  const orderCurrency = str(order["currency"], "USD").toUpperCase();
  const currency = str(input["currency"], orderCurrency).trim().toUpperCase().slice(0, 3) || "USD";
  if (currency !== orderCurrency) fail("Currency does not match the order.", 400);
  const note = str(input["note"], "").trim().slice(0, 500);
  const conn = await getPool().getConnection();
  let recId = 0;
  try {
    await conn.beginTransaction();
    const [result] = await conn.execute(
      "INSERT INTO manual_reconciliations (order_id, bank_reference, amount_cents, currency, verified_by, note) VALUES (?, ?, ?, ?, ?, ?)",
      [orderId, bankRef.slice(0, 120), amountCents, currency, actor, note],
    );
    recId = insertId(result);
    const paymentStatus = amountCents >= Number(order["total_cents"] ?? 0) ? "paid" : "partially_paid";
    await conn.execute(
      "UPDATE orders SET payment_status = ?, status = 'confirmed', updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
      [paymentStatus, orderId],
    );
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    translateDbError(error, "That bank reference has already been reconciled.");
  } finally {
    conn.release();
  }
  const after = await getOrder(orderId);
  await auditLog(actor, "order.reconcile", "order", String(orderId), null, {
    bankReference: bankRef,
    amountCents,
    reconciliationId: recId,
  });
  return {
    id: recId,
    orderId,
    bankReference: bankRef,
    amountCents,
    currency,
    paymentStatus: amountCents >= Number(order["total_cents"] ?? 0) ? "paid" : "partially_paid",
    order: after,
  };
}

/* -------------------------------- dashboard ------------------------------- */

const DATE_MS = 24 * 60 * 60 * 1000;

function utcDay(offsetDays: number): string {
  const now = new Date();
  const utc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return new Date(utc - offsetDays * DATE_MS).toISOString().slice(0, 10);
}

export async function dashboardMetrics(): Promise<Row> {
  const orders = await listOrders();
  const confirmedStatuses = ["confirmed", "shipped", "delivered"];
  let revenueCents = 0;
  const byStatus: Record<string, number> = {};
  const byFulfillment: Record<string, number> = {};
  const byRxStatus: Record<string, number> = {};
  const byPaymentStatus: Record<string, number> = {};
  const last30: Record<string, { orders: number; revenueCents: number }> = {};
  for (let i = 29; i >= 0; i -= 1) last30[utcDay(i)] = { orders: 0, revenueCents: 0 };

  for (const order of orders) {
    const status = str(order["status"], "");
    byStatus[status] = (byStatus[status] ?? 0) + 1;
    const ful = str(order["fulfillmentStatus"], "unfulfilled");
    byFulfillment[ful] = (byFulfillment[ful] ?? 0) + 1;
    const rx = str(order["rxStatus"], "pending");
    byRxStatus[rx] = (byRxStatus[rx] ?? 0) + 1;
    const pay = str(order["paymentStatus"], "unpaid");
    byPaymentStatus[pay] = (byPaymentStatus[pay] ?? 0) + 1;
    const total = Number(order["totalCents"] ?? 0);
    if (confirmedStatuses.includes(status)) revenueCents += total;
    const day = str(order["createdAt"], "").slice(0, 10);
    if (last30[day]) {
      last30[day].orders += 1;
      if (confirmedStatuses.includes(status)) last30[day].revenueCents += total;
    }
  }

  const count = async (table: string, where = "") => {
    const row = await queryOne(`SELECT COUNT(*) AS n FROM ${table}${where ? ` WHERE ${where}` : ""}`);
    return Number(row?.["n"] ?? 0);
  };

  return {
    orders: {
      total: orders.length,
      confirmed: byStatus["confirmed"] ?? 0,
      pending: byStatus["pending"] ?? 0,
      cancelled: byStatus["cancelled"] ?? 0,
      error: byStatus["error"] ?? 0,
      shipped: byStatus["shipped"] ?? 0,
      delivered: byStatus["delivered"] ?? 0,
      revenueCents,
    },
    byStatus,
    byFulfillment,
    byRxStatus,
    byPaymentStatus,
    daily: Object.entries(last30).map(([date, value]) => ({ date, ...value })),
    counts: {
      products: await count("products"),
      publishedProducts: await count("products", "status = 'published'"),
      accessories: await count("accessories"),
      posts: await count("posts"),
      publishedPosts: await count("posts", "status = 'published'"),
      reviews: await count("reviews"),
      pendingReviews: await count("reviews", "status = 'pending'"),
      leads: await count("leads"),
      newLeads: await count("leads", "status = 'new'"),
      users: await count("users"),
      coupons: await count("coupons"),
      rxPending: await count("rx_cases", "status = 'pending'"),
      refundsPending: await count("refunds", "status = 'pending'"),
    },
  };
}

