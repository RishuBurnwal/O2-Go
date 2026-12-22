/**
 * Public (storefront) server data helpers: catalog hydration, lead capture,
 * order-status lookup and customer account sessions. Mirrors the production
 * PHP API (public/api/index.php).
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import {
  affected,
  fail,
  getPool,
  hasOwn,
  hashCustomerPassword,
  insertId,
  listAccessories,
  listProducts,
  num,
  query,
  queryOne,
  str,
  translateDbError,
  verifyCustomerPassword,
  type Param,
  type Row,
} from "./db.server";

/* ------------------------------ public catalog ---------------------------- */

function formatPostDate(value: string): string {
  if (!value) return "";
  const date = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export async function catalogPayload(): Promise<Row> {
  const productRows = await query(
    "SELECT * FROM products WHERE status = 'published' ORDER BY position, slug",
  );
  const variants = await query(
    "SELECT * FROM product_variants ORDER BY product_slug, position, variant_code",
  );
  const compat = await query("SELECT accessory_id, product_slug FROM accessory_compatibility");
  const allProducts = await listProducts();
  const bySlug = new Map(allProducts.map((p) => [p.slug, p]));

  const products = productRows.map((row) => {
    const slug = String(row["slug"]);
    const p = bySlug.get(slug) ?? {
      slug,
      name: String(row["name"] ?? ""),
      brand: String(row["brand"] ?? ""),
      type: "Portable" as const,
      price: Number(row["price"] ?? 0),
      image: String(row["image"] ?? ""),
      gallery: [],
      tagline: "",
      short: "",
      description: "",
      weight: 0,
      settings: "",
      maxSetting: 0,
      battery: "",
      batteryHours: 0,
      warranty: "",
      noise: "",
      faa: false,
      sku: "",
      delivery: "",
      dimensions: "",
      bestFor: [],
      included: [],
      batteryOptions: [],
      listPrice: null,
      salePrice: null,
      saleStartsAt: null,
      saleEndsAt: null,
      gtin: "",
      mpn: "",
      status: "published",
      position: 0,
      requiresRx: true,
      inventoryBehavior: "supplier_on_demand",
      stockStatus: "available",
      purchaseLimit: null,
      supplierRef: "",
      supplierCost: null,
      seoTitle: "",
      seoDescription: "",
      canonicalPolicy: "self",
      indexStatus: "index",
      createdAt: "",
      updatedAt: "",
    };
    void variants;
    const accessoryIds = compat
      .filter((c) => str(c["product_slug"], "") === slug)
      .map((c) => str(c["accessory_id"], ""));
    return { ...p, accessoryIds };
  });

  const accessoryRows = await query(
    "SELECT * FROM accessories WHERE is_published = 1 ORDER BY position, id",
  );
  const accessories = accessoryRows.map((row) => ({
    id: str(row["id"], ""),
    name: str(row["name"], ""),
    price: Number(row["price"] ?? 0),
    image: str(row["image"], ""),
    note: str(row["note"], ""),
    fits: compat
      .filter((c) => str(c["accessory_id"], "") === str(row["id"], ""))
      .map((c) => str(c["product_slug"], "")),
    included: false,
  }));
  void listAccessories;

  const brandRows = await query(
    "SELECT * FROM brands WHERE is_published = 1 ORDER BY position, name",
  );
  const brands = brandRows.map((r) => ({
    slug: str(r["slug"], ""),
    name: str(r["name"], ""),
    line: str(r["line"], ""),
    about: str(r["about"], ""),
    founded: str(r["founded"], ""),
    flagship: str(r["flagship"], ""),
  }));

  const postRows = await query(
    "SELECT * FROM posts WHERE status = 'published' ORDER BY COALESCE(published_at, updated_at) DESC, id DESC",
  );
  const posts = postRows.map((r) => ({
    slug: str(r["slug"], ""),
    title: str(r["title"], ""),
    category: str(r["category"], ""),
    date: formatPostDate(str(r["published_at"], "")),
    read: `${Math.max(1, Number(r["read_minutes"] ?? 5))} min read`,
    image: str(r["image"], ""),
    excerpt: str(r["excerpt"], ""),
    body: str(r["body"], ""),
    seoTitle: str(r["seo_title"], ""),
    seoDescription: str(r["seo_description"], ""),
  }));

  const faqRows = await query("SELECT * FROM faqs WHERE is_published = 1 ORDER BY position, id");
  const faqs = faqRows.map((r) => ({
    id: Number(r["id"]),
    productSlug: r["product_slug"] ? str(r["product_slug"], "") : null,
    q: str(r["question"], ""),
    a: str(r["answer"], ""),
  }));

  const reviewRows = await query(
    "SELECT * FROM reviews WHERE status = 'published' ORDER BY created_at DESC, id DESC",
  );
  const reviews = reviewRows.map((r) => ({
    productSlug: r["product_slug"] ? str(r["product_slug"], "") : null,
    name: str(r["author_name"], ""),
    city: str(r["city"], ""),
    rating: Number(r["rating"] ?? 5),
    title: str(r["title"], ""),
    body: str(r["body"], ""),
    date: str(r["published_at"] ?? r["created_at"] ?? "", ""),
    verified: Number(r["is_verified"] ?? 0) === 1,
  }));

  const settings: Record<string, unknown> = {};
  for (const r of await query("SELECT * FROM settings")) {
    const raw = str(r["value"], "");
    try {
      settings[str(r["key"], "")] = raw ? (JSON.parse(raw) as unknown) : null;
    } catch {
      settings[str(r["key"], "")] = raw;
    }
  }

  return {
    products,
    accessories,
    brands,
    posts,
    faqs,
    reviews,
    settings,
    generatedAt: new Date().toISOString(),
  };
}

/* -------------------------------- lead capture ---------------------------- */

export async function createLead(input: Record<string, unknown>): Promise<Row> {
  const name = str(input["name"], "").trim();
  const email = str(input["email"], "").trim();
  const phone = str(input["phone"], "").trim();
  const message = str(input["message"], "").trim();
  const topic = str(input["topic"], "General").trim() || "General";
  const pref = str(input["contactPreference"], "phone");
  if (name.length < 2) fail("Please enter your name.", 400);
  if (!email && !phone) fail("Add an email or a phone number so we can reach you.", 400);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fail("That email address does not look right.", 400);
  }
  if (!message) fail("Please tell us how we can help.", 400);
  let productSlug = str(input["productSlug"], "");
  if (productSlug) {
    const exists = await queryOne("SELECT 1 AS ok FROM products WHERE slug = ? LIMIT 1", [productSlug]);
    if (!exists) productSlug = "";
  }
  try {
    const [result] = await getPool().execute(
      "INSERT INTO leads (name, email, phone, contact_preference, topic, message, product_slug, page_path, source, status, consent_version, consent_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, NOW())",
      [
        name,
        email,
        phone,
        ["phone", "email", "sms"].includes(pref) ? pref : "phone",
        topic,
        message,
        productSlug || null,
        str(input["pagePath"], "/need-help"),
        str(input["source"], "need-help"),
        "v1",
      ],
    );
    return { ok: true, id: insertId(result) };
  } catch (error) {
    translateDbError(error, "Could not send your message. Please try again.");
  }
}

/* ------------------------------ order status ------------------------------ */

export async function publicOrderStatus(reference: string, email: string): Promise<Row | null> {
  const ref = reference.trim();
  const mail = email.trim().toLowerCase();
  if (!ref || !mail) return null;
  const row = await queryOne("SELECT * FROM orders WHERE reference = ? LIMIT 1", [ref]);
  if (!row || str(row["customer_email"], "").trim().toLowerCase() !== mail) return null;
  const items = await query("SELECT * FROM order_items WHERE order_id = ? ORDER BY id", [
    Number(row["id"]),
  ]);
  const shipping = (() => {
    const raw = row["shipping_address"];
    if (typeof raw === "string") {
      try {
        const parsed: unknown = JSON.parse(raw);
        return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
      } catch {
        return {};
      }
    }
    return raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  })();
  return {
    reference: str(row["reference"], ""),
    status: str(row["status"], ""),
    paymentMethod: str(row["payment_method"], ""),
    paymentStatus: str(row["payment_status"], ""),
    createdAt: str(row["created_at"], ""),
    updatedAt: str(row["updated_at"], ""),
    customerName: str(row["customer_name"], ""),
    shippingCity: str(shipping["city"], ""),
    shippingState: str(shipping["state"], ""),
    subtotalCents: Number(row["subtotal_cents"] ?? 0),
    discountCents: Number(row["discount_cents"] ?? 0),
    shippingCents: Number(row["shipping_cents"] ?? 0),
    taxCents: Number(row["tax_cents"] ?? 0),
    totalCents: Number(row["total_cents"] ?? 0),
    couponCode: str(row["coupon_code"], ""),
    items: items.map((it) => ({
      name: str(it["name"], ""),
      kind: str(it["kind"], "product"),
      qty: Number(it["qty"] ?? 0),
      lineTotalCents: Number(it["line_total_cents"] ?? 0),
    })),
  };
}

/* ----------------------------- customer accounts -------------------------- */

const CUSTOMER_IDLE_SECONDS = 7 * 86400;
const CUSTOMER_MAX_SESSION_SECONDS = 30 * 86400;

export function customerTokenFromRequest(request: Request): string {
  const header = request.headers.get("x-customer-token");
  if (header && header.trim()) return header.trim();
  const auth = request.headers.get("authorization");
  if (auth && auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)o2go_customer=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : "";
}

function customerFromRow(row: Row): Row {
  return {
    id: Number(row["id"] ?? 0),
    name: str(row["name"], ""),
    email: str(row["email"], ""),
    phone: str(row["phone"], ""),
    role: str(row["role"], "customer"),
    status: str(row["status"], "active"),
    createdAt: str(row["created_at"], ""),
    lastLoginAt: row["last_login_at"] ? str(row["last_login_at"], "") : null,
  };
}

async function createCustomerSession(userId: number): Promise<{ token: string; session: Row }> {
  const now = Date.now();
  await getPool().execute("DELETE FROM customer_sessions WHERE expires_at < ?", [now]);
  const token = randomBytes(32).toString("hex");
  const expiry = Math.min(
    now + CUSTOMER_IDLE_SECONDS * 1000,
    now + CUSTOMER_MAX_SESSION_SECONDS * 1000,
  );
  await getPool().execute(
    "INSERT INTO customer_sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
    [token, userId, expiry],
  );
  return {
    token,
    session: {
      idleExpiresAt: Math.round(expiry / 1000),
      absoluteExpiresAt: Math.round((now + CUSTOMER_MAX_SESSION_SECONDS * 1000) / 1000),
      idleSeconds: CUSTOMER_IDLE_SECONDS,
    },
  };
}

export type CustomerAuthResult = {
  user: Row;
  token: string;
  session: Row;
};

export async function registerCustomer(input: Record<string, unknown>): Promise<CustomerAuthResult> {
  const name = str(input["name"], "").trim();
  const email = str(input["email"], "").trim().toLowerCase();
  const phone = str(input["phone"], "").trim();
  const password = str(input["password"], "");
  if (name.length < 2) {
    fail("Please enter your full name.", 400, { fields: { name: "Enter your name." } });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fail("Please enter a valid email address.", 400, { fields: { email: "Enter a valid email." } });
  }
  if (password.length < 6) {
    fail("Password must be at least 6 characters.", 400, {
      fields: { password: "Use at least 6 characters." },
    });
  }
  if (phone && phone.replace(/\D/g, "").length < 7) {
    fail("Please enter a valid phone number.", 400, { fields: { phone: "Enter a valid phone." } });
  }
  let userId = 0;
  try {
    const [result] = await getPool().execute(
      "INSERT INTO users (name, email, phone, role, status, password_hash, email_verified_at) VALUES (?, ?, ?, 'customer', 'active', ?, NOW())",
      [name, email, phone, hashCustomerPassword(password)],
    );
    userId = insertId(result);
  } catch (error) {
    translateDbError(error, "An account with that email already exists. Try signing in.");
  }
  const row = await queryOne("SELECT * FROM users WHERE id = ? LIMIT 1", [userId]);
  const session = await createCustomerSession(userId);
  return { user: customerFromRow(row ?? {}), token: session.token, session: session.session };
}

export async function loginCustomer(input: Record<string, unknown>): Promise<CustomerAuthResult> {
  const email = str(input["email"], "").trim().toLowerCase();
  const password = str(input["password"], "");
  if (!email || !password) fail("Enter your email and password.", 400);
  const row = await queryOne("SELECT * FROM users WHERE email = ? LIMIT 1", [email]);
  if (!row) fail("Invalid email or password.", 401);
  if (str(row["status"], "") !== "active") {
    fail("This account is disabled. Please contact support.", 403);
  }
  const stored = str(row["password_hash"], "");
  if (!verifyCustomerPassword(password, stored)) {
    await getPool().execute(
      "UPDATE users SET failed_login_count = failed_login_count + 1 WHERE id = ?",
      [Number(row["id"])],
    );
    fail("Invalid email or password.", 401);
  }
  await getPool().execute(
    "UPDATE users SET failed_login_count = 0, last_login_at = NOW() WHERE id = ?",
    [Number(row["id"])],
  );
  const session = await createCustomerSession(Number(row["id"]));
  return { user: customerFromRow(row), token: session.token, session: session.session };
}

export type CustomerState = { user: Row; token: string };

export async function customerForToken(token: string): Promise<CustomerState | null> {
  if (!token) return null;
  const sess = await queryOne(
    "SELECT token, user_id, expires_at, created_at FROM customer_sessions WHERE token = ? LIMIT 1",
    [token],
  );
  if (!sess) return null;
  const now = Date.now();
  const createdRaw = str(sess["created_at"], "");
  const createdMs = createdRaw
    ? new Date(createdRaw.includes("T") ? createdRaw : `${createdRaw.replace(" ", "T")}Z`).getTime()
    : now;
  const absoluteMs = createdMs + CUSTOMER_MAX_SESSION_SECONDS * 1000;
  if (now >= absoluteMs || now >= Number(sess["expires_at"] ?? 0)) {
    await getPool().execute("DELETE FROM customer_sessions WHERE token = ?", [token]);
    return null;
  }
  const newExpiry = Math.min(now + CUSTOMER_IDLE_SECONDS * 1000, absoluteMs);
  await getPool().execute("UPDATE customer_sessions SET expires_at = ? WHERE token = ?", [
    newExpiry,
    token,
  ]);
  const userRow = await queryOne("SELECT * FROM users WHERE id = ? LIMIT 1", [
    Number(sess["user_id"]),
  ]);
  if (!userRow || str(userRow["status"], "") !== "active") {
    await getPool().execute("DELETE FROM customer_sessions WHERE token = ?", [token]);
    return null;
  }
  return { user: customerFromRow(userRow), token };
}

export async function deleteCustomerSession(token: string): Promise<void> {
  if (!token) return;
  await getPool().execute("DELETE FROM customer_sessions WHERE token = ?", [token]);
}

export async function customerOrders(email: string): Promise<Row[]> {
  const rows = await query(
    "SELECT * FROM orders WHERE customer_email = ? ORDER BY created_at DESC, id DESC LIMIT 50",
    [email.toLowerCase()],
  );
  return rows.map((row) => ({
    reference: str(row["reference"], ""),
    status: str(row["status"], "pending"),
    paymentStatus: str(row["payment_status"], "unpaid"),
    totalCents: Number(row["total_cents"] ?? 0),
    createdAt: str(row["created_at"], ""),
  }));
}
