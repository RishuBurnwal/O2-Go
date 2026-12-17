/**
 * MariaDB (Hostinger) database layer for the O2 Go storefront + admin panel.
 *
 * Connection settings come from the environment (see `.env.example`):
 *   DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, DB_SSL
 *
 * `.env` at the repo root is loaded automatically when present (gitignored).
 * All helpers are async because the driver is `mysql2/promise`. Schema lives
 * in `db/schema.sql` (30 tables, SOP sections 11-14 & 21-22).
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

/* ------------------------------ env + pool ------------------------------- */

function loadDotEnv(): void {
  const file = path.join(process.cwd(), ".env");
  if (!existsSync(file)) return;
  try {
    // Node >= 20.12: never overrides variables that are already set.
    if (typeof process.loadEnvFile === "function") process.loadEnvFile(file);
  } catch {
    /* ignore malformed or unreadable .env */
  }
}
loadDotEnv();

export const DB_HOST = process.env["DB_HOST"] || "127.0.0.1";
export const DB_PORT = Number(process.env["DB_PORT"] || 3306) || 3306;
export const DB_USER = process.env["DB_USER"] || "root";
export const DB_PASSWORD = process.env["DB_PASSWORD"] || "";
export const DB_NAME = process.env["DB_NAME"] || "o2go";
export const DB_SSL = process.env["DB_SSL"] === "1";

let pool: mysql.Pool | undefined;

export function getPool(): mysql.Pool {
  if (pool) return pool;
  pool = mysql.createPool({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    charset: "utf8mb4",
    timezone: "Z",
    // Keep DATETIME columns as 'YYYY-MM-DD HH:MM:SS.mmm' strings in API payloads.
    dateStrings: true,
    ...(DB_SSL ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  return pool;
}

type Row = Record<string, unknown>;
type Param = string | number | null;

async function query(sql: string, params: Param[] = []): Promise<Row[]> {
  const [rows] = await getPool().execute(sql, params);
  return rows as Row[];
}

async function queryOne(sql: string, params: Param[] = []): Promise<Row | undefined> {
  const rows = await query(sql, params);
  return rows[0];
}

function affected(result: unknown): number {
  const header = result as { affectedRows?: number } | undefined;
  return Number(header?.affectedRows ?? 0);
}

function insertId(result: unknown): number {
  const header = result as { insertId?: number } | undefined;
  return Number(header?.insertId ?? 0);
}

function translateDbError(error: unknown, duplicateMessage?: string): never {
  const code = (error as { code?: string } | undefined)?.code;
  if (duplicateMessage && code === "ER_DUP_ENTRY") throw new Error(duplicateMessage);
  throw error;
}

/* ------------------------------ catalog rows ------------------------------ */

export type ProductRow = {
  slug: string;
  name: string;
  brand: string;
  type: "Portable" | "Home";
  price: number;
  image: string;
  gallery: string[];
  tagline: string;
  short: string;
  weight: number;
  settings: string;
  maxSetting: number;
  battery: string;
  batteryHours: number;
  warranty: string;
  noise: string;
  faa: boolean;
  sku: string;
  delivery: string;
  dimensions: string;
  bestFor: string[];
  included: string[];
  batteryOptions: { id: string; label: string; price: number }[];
};

export type AccessoryRow = {
  id: string;
  name: string;
  price: number;
  image: string;
  note: string;
  fits: string[];
};

export async function listProducts(): Promise<ProductRow[]> {
  const rows = await query("SELECT * FROM products ORDER BY position, slug");
  const optionRows = await query(
    "SELECT * FROM product_variants ORDER BY product_slug, position, variant_code",
  );
  return rows.map((row) => productFromRow(row, optionRows));
}

export async function getProduct(slug: string): Promise<ProductRow | null> {
  const row = await queryOne("SELECT * FROM products WHERE slug = ? LIMIT 1", [slug]);
  if (!row) return null;
  const optionRows = await query(
    "SELECT * FROM product_variants WHERE product_slug = ? ORDER BY position, variant_code",
    [slug],
  );
  return productFromRow(row, optionRows);
}

function productFromRow(row: Row, optionRows: Row[]): ProductRow {
  const slug = String(row["slug"]);
  return {
    slug,
    name: String(row["name"]),
    brand: String(row["brand"]),
    type: String(row["type"]) === "Home" ? "Home" : "Portable",
    price: Number(row["price"]),
    image: String(row["image"] ?? ""),
    gallery: parseJsonArray(row["gallery"]),
    tagline: String(row["tagline"] ?? ""),
    short: String(row["short"] ?? ""),
    weight: Number(row["weight"]),
    settings: String(row["settings"] ?? ""),
    maxSetting: Number(row["max_setting"]),
    battery: String(row["battery"] ?? ""),
    batteryHours: Number(row["battery_hours"]),
    warranty: String(row["warranty"] ?? ""),
    noise: String(row["noise"] ?? ""),
    faa: Number(row["faa"]) === 1 || row["faa"] === true,
    sku: String(row["sku"] ?? ""),
    delivery: String(row["delivery"] ?? ""),
    dimensions: String(row["dimensions"] ?? ""),
    bestFor: parseJsonArray(row["best_for"]),
    included: parseJsonArray(row["included"]),
    batteryOptions: optionRows
      .filter((o) => String(o["product_slug"]) === slug)
      .map((o) => ({
        id: String(o["variant_code"]),
        label: String(o["label"]),
        price: Number(o["price"]),
      })),
  };
}

export async function saveProduct(
  input: Partial<ProductRow> & { slug: string },
): Promise<ProductRow> {
  const slug = String(input.slug).trim();
  if (!slug) throw new Error("Product slug is required.");
  const existing = await getProduct(slug);
  const merged: ProductRow = {
    slug,
    name: str(input.name, existing?.name ?? slug),
    brand: str(input.brand, existing?.brand ?? "oxygo"),
    type:
      input.type === "Home" || input.type === "Portable"
        ? input.type
        : (existing?.type ?? "Portable"),
    price: num(input.price, existing?.price ?? 0),
    image: str(input.image, existing?.image ?? ""),
    gallery: Array.isArray(input.gallery) ? input.gallery.map(String) : (existing?.gallery ?? []),
    tagline: str(input.tagline, existing?.tagline ?? ""),
    short: str(input.short, existing?.short ?? ""),
    weight: num(input.weight, existing?.weight ?? 0),
    settings: str(input.settings, existing?.settings ?? ""),
    maxSetting: num(input.maxSetting, existing?.maxSetting ?? 0),
    battery: str(input.battery, existing?.battery ?? ""),
    batteryHours: num(input.batteryHours, existing?.batteryHours ?? 0),
    warranty: str(input.warranty, existing?.warranty ?? ""),
    noise: str(input.noise, existing?.noise ?? ""),
    faa: typeof input.faa === "boolean" ? input.faa : (existing?.faa ?? false),
    sku: str(input.sku, existing?.sku ?? ""),
    delivery: str(input.delivery, existing?.delivery ?? ""),
    dimensions: str(input.dimensions, existing?.dimensions ?? ""),
    bestFor: Array.isArray(input.bestFor) ? input.bestFor.map(String) : (existing?.bestFor ?? []),
    included: Array.isArray(input.included)
      ? input.included.map(String)
      : (existing?.included ?? []),
    batteryOptions: Array.isArray(input.batteryOptions)
      ? input.batteryOptions.map((option) => ({
          id: String(option.id),
          label: String(option.label),
          price: Number(option.price) || 0,
        }))
      : (existing?.batteryOptions ?? []),
  };

  // Brand has a FK to `brands(slug)`; auto-register a minimal brand row so the
  // admin panel can introduce new brands without a separate step.
  await getPool().execute(
    `INSERT IGNORE INTO brands (slug, name, about, position, is_published)
     VALUES (?, ?, '', 0, 1)`,
    [merged.brand.slice(0, 80), merged.brand.slice(0, 120)],
  );

  const nextRow = await queryOne("SELECT COALESCE(MAX(position), -1) + 1 AS next FROM products");
  const position = existing
    ? Number(
        (await queryOne("SELECT position FROM products WHERE slug = ? LIMIT 1", [slug]))?.[
          "position"
        ] ?? 0,
      )
    : Number(nextRow?.["next"] ?? 0);

  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `INSERT INTO products (
         slug, name, brand, type, price, image, gallery, tagline, short, weight,
         settings, max_setting, battery, battery_hours, warranty, noise, faa, sku,
         delivery, dimensions, best_for, included, position, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')
       ON DUPLICATE KEY UPDATE
         name = VALUES(name), brand = VALUES(brand), type = VALUES(type),
         price = VALUES(price), image = VALUES(image), gallery = VALUES(gallery),
         tagline = VALUES(tagline), short = VALUES(short), weight = VALUES(weight),
         settings = VALUES(settings), max_setting = VALUES(max_setting),
         battery = VALUES(battery), battery_hours = VALUES(battery_hours),
         warranty = VALUES(warranty), noise = VALUES(noise), faa = VALUES(faa),
         sku = VALUES(sku), delivery = VALUES(delivery), dimensions = VALUES(dimensions),
         best_for = VALUES(best_for), included = VALUES(included), position = VALUES(position)`,
      [
        merged.slug,
        merged.name,
        merged.brand,
        merged.type,
        merged.price,
        merged.image,
        JSON.stringify(merged.gallery),
        merged.tagline,
        merged.short,
        merged.weight,
        merged.settings,
        merged.maxSetting,
        merged.battery,
        merged.batteryHours,
        merged.warranty,
        merged.noise,
        merged.faa ? 1 : 0,
        merged.sku,
        merged.delivery,
        merged.dimensions,
        JSON.stringify(merged.bestFor),
        JSON.stringify(merged.included),
        position,
      ],
    );
    await conn.execute("DELETE FROM product_variants WHERE product_slug = ?", [slug]);
    for (let index = 0; index < merged.batteryOptions.length; index += 1) {
      const option = merged.batteryOptions[index]!;
      await conn.execute(
        `INSERT INTO product_variants
           (product_slug, variant_code, label, price, sku, stock_status, is_active, position)
         VALUES (?, ?, ?, ?, '', 'in_stock', 1, ?)`,
        [slug, option.id, option.label, option.price, index],
      );
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    translateDbError(error);
  } finally {
    conn.release();
  }
  return merged;
}

export async function deleteProduct(slug: string): Promise<boolean> {
  const [result] = await getPool().execute("DELETE FROM products WHERE slug = ?", [slug]);
  return affected(result) > 0;
}

export async function listAccessories(): Promise<AccessoryRow[]> {
  const rows = await query(
    `SELECT a.id, a.name, a.price, a.image, a.note, a.position,
            GROUP_CONCAT(c.product_slug ORDER BY c.product_slug SEPARATOR ',') AS fits
     FROM accessories a
     LEFT JOIN accessory_compatibility c ON c.accessory_id = a.id
     GROUP BY a.id, a.name, a.price, a.image, a.note, a.position
     ORDER BY a.position, a.id`,
  );
  return rows.map((row) => ({
    id: String(row["id"]),
    name: String(row["name"]),
    price: Number(row["price"]),
    image: String(row["image"] ?? ""),
    note: String(row["note"] ?? ""),
    fits: row["fits"] ? String(row["fits"]).split(",").filter(Boolean) : [],
  }));
}

export async function saveAccessory(
  input: Partial<AccessoryRow> & { id: string },
): Promise<AccessoryRow> {
  const id = String(input.id).trim();
  if (!id) throw new Error("Accessory id is required.");
  const existing = (await listAccessories()).find((a) => a.id === id);
  const merged: AccessoryRow = {
    id,
    name: str(input.name, existing?.name ?? id),
    price: num(input.price, existing?.price ?? 0),
    image: str(input.image, existing?.image ?? ""),
    note: str(input.note, existing?.note ?? ""),
    fits: Array.isArray(input.fits) ? input.fits.map(String) : (existing?.fits ?? []),
  };
  const nextRow = await queryOne("SELECT COALESCE(MAX(position), -1) + 1 AS next FROM accessories");
  const position = existing
    ? Number(
        (await queryOne("SELECT position FROM accessories WHERE id = ? LIMIT 1", [id]))?.[
          "position"
        ] ?? 0,
      )
    : Number(nextRow?.["next"] ?? 0);

  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `INSERT INTO accessories (id, name, price, image, note, position, is_published)
       VALUES (?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         name = VALUES(name), price = VALUES(price), image = VALUES(image),
         note = VALUES(note), position = VALUES(position)`,
      [merged.id, merged.name, merged.price, merged.image, merged.note, position],
    );
    await conn.execute("DELETE FROM accessory_compatibility WHERE accessory_id = ?", [id]);
    // INSERT IGNORE: a compatibility entry pointing at a missing product is skipped.
    for (const slug of merged.fits) {
      await conn.execute(
        "INSERT IGNORE INTO accessory_compatibility (accessory_id, product_slug) VALUES (?, ?)",
        [id, slug],
      );
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    translateDbError(error);
  } finally {
    conn.release();
  }
  return merged;
}

export async function deleteAccessory(id: string): Promise<boolean> {
  const [result] = await getPool().execute("DELETE FROM accessories WHERE id = ?", [id]);
  return affected(result) > 0;
}

/* --------------------------------- orders --------------------------------- */

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "cancelled",
  "error",
  "shipped",
  "delivered",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === "string" && (ORDER_STATUSES as readonly string[]).includes(value);
}

export async function listOrders(filter?: { status?: string }): Promise<Record<string, unknown>[]> {
  const rows =
    filter?.status && filter.status !== "all"
      ? await query("SELECT * FROM orders WHERE status = ? ORDER BY id DESC", [filter.status])
      : await query("SELECT * FROM orders ORDER BY id DESC");
  const allItems = await query("SELECT * FROM order_items ORDER BY id");
  return rows.map((row) => orderFromRow(row, allItems));
}

export async function getOrder(
  idOrReference: string | number,
): Promise<Record<string, unknown> | null> {
  const byId = typeof idOrReference === "number" || /^\d+$/.test(String(idOrReference));
  const row = byId
    ? await queryOne("SELECT * FROM orders WHERE id = ? LIMIT 1", [Number(idOrReference)])
    : await queryOne("SELECT * FROM orders WHERE reference = ? LIMIT 1", [String(idOrReference)]);
  if (!row) return null;
  const items = await query("SELECT * FROM order_items WHERE order_id = ? ORDER BY id", [
    Number(row["id"]),
  ]);
  return orderFromRow(row, items);
}

function orderFromRow(row: Row, items: Row[]): Record<string, unknown> {
  const id = Number(row["id"]);
  return {
    id,
    reference: String(row["reference"]),
    status: String(row["status"]),
    paymentMethod: String(row["payment_method"] ?? ""),
    paymentStatus: String(row["payment_status"] ?? ""),
    paymentOrderId: String(row["payment_order_id"] ?? ""),
    paymentCaptureId: String(row["payment_capture_id"] ?? ""),
    customerName: String(row["customer_name"] ?? ""),
    customerEmail: String(row["customer_email"] ?? ""),
    customerPhone: String(row["customer_phone"] ?? ""),
    shippingAddress: parseJsonObject(row["shipping_address"]),
    delivery: parseJsonObject(row["delivery"]),
    rx: parseJsonObject(row["rx"]),
    subtotalCents: Number(row["subtotal_cents"] ?? 0),
    discountCents: Number(row["discount_cents"] ?? 0),
    shippingCents: Number(row["shipping_cents"] ?? 0),
    taxCents: Number(row["tax_cents"] ?? 0),
    totalCents: Number(row["total_cents"] ?? 0),
    couponCode: String(row["coupon_code"] ?? ""),
    notes: String(row["notes"] ?? ""),
    createdAt: String(row["created_at"] ?? ""),
    updatedAt: String(row["updated_at"] ?? ""),
    items: items
      .filter((item) => Number(item["order_id"]) === id)
      .map((item) => ({
        id: Number(item["id"]),
        kind: String(item["kind"] ?? "product"),
        ref: String(item["ref"] ?? ""),
        name: String(item["name"] ?? ""),
        qty: Number(item["qty"] ?? 0),
        unitPriceCents: Number(item["unit_price_cents"] ?? 0),
        lineTotalCents: Number(item["line_total_cents"] ?? 0),
        meta: parseJsonObject(item["meta"]),
      })),
  };
}

export type NewOrderInput = {
  reference?: string;
  status?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  paymentOrderId?: string;
  paymentCaptureId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  shippingAddress?: unknown;
  delivery?: unknown;
  rx?: unknown;
  subtotalCents?: number;
  shippingCents?: number;
  taxCents?: number;
  totalCents?: number;
  notes?: string;
  items?: {
    kind?: string;
    ref?: string;
    name?: string;
    qty?: number;
    unitPriceCents?: number;
    lineTotalCents?: number;
    meta?: unknown;
  }[];
};

export async function createOrder(input: NewOrderInput): Promise<Record<string, unknown>> {
  const reference = (input.reference ?? "").trim() || makeReference();
  const existing = await queryOne("SELECT id FROM orders WHERE reference = ? LIMIT 1", [reference]);
  if (existing) return (await getOrder(Number(existing["id"]))) as Record<string, unknown>;
  const status = isOrderStatus(input.status) ? input.status : "pending";
  const items = Array.isArray(input.items) ? input.items : [];
  const subtotalCents =
    input.subtotalCents ?? items.reduce((sum, item) => sum + num(item.lineTotalCents, 0), 0);
  const totalCents =
    input.totalCents ?? subtotalCents + num(input.shippingCents, 0) + num(input.taxCents, 0);

  const conn = await getPool().getConnection();
  let orderId = 0;
  try {
    await conn.beginTransaction();
    const [result] = await conn.execute(
      `INSERT INTO orders (
         reference, status, payment_method, payment_status, payment_order_id, payment_capture_id,
         customer_name, customer_email, customer_phone, shipping_address, delivery, rx,
         subtotal_cents, discount_cents, shipping_cents, tax_cents, total_cents, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      [
        reference,
        status,
        str(input.paymentMethod, ""),
        str(input.paymentStatus, ""),
        str(input.paymentOrderId, ""),
        str(input.paymentCaptureId, ""),
        str(input.customerName, ""),
        str(input.customerEmail, ""),
        str(input.customerPhone, ""),
        JSON.stringify(input.shippingAddress ?? {}),
        JSON.stringify(input.delivery ?? {}),
        JSON.stringify(input.rx ?? {}),
        subtotalCents,
        num(input.shippingCents, 0),
        num(input.taxCents, 0),
        totalCents,
        str(input.notes, ""),
      ],
    );
    orderId = insertId(result);
    for (const item of items) {
      const qty = Math.max(1, num(item.qty, 1));
      const unit = num(item.unitPriceCents, 0);
      await conn.execute(
        `INSERT INTO order_items (order_id, kind, ref, name, qty, unit_price_cents, line_total_cents, meta)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          str(item.kind, "product"),
          str(item.ref, ""),
          str(item.name, "Item"),
          qty,
          unit,
          num(item.lineTotalCents, unit * qty),
          JSON.stringify(item.meta ?? {}),
        ],
      );
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
  return (await getOrder(orderId)) as Record<string, unknown>;
}

export async function updateOrderStatus(
  idOrReference: string | number,
  status: string,
): Promise<Record<string, unknown> | null> {
  if (!isOrderStatus(status)) throw new Error("Invalid order status.");
  const order = await getOrder(idOrReference);
  if (!order) return null;
  await getPool().execute(
    "UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
    [status, Number(order["id"])],
  );
  return getOrder(Number(order["id"]));
}

export async function updateOrder(
  idOrReference: string | number,
  patch: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  const order = await getOrder(idOrReference);
  if (!order) return null;
  const id = Number(order["id"]);

  const sets: string[] = [];
  const values: Param[] = [];
  const set = (column: string, value: Param) => {
    sets.push(`${column} = ?`);
    values.push(value);
  };

  if (patch["status"] !== undefined) {
    if (!isOrderStatus(patch["status"])) throw new Error("Invalid order status.");
    set("status", String(patch["status"]));
  }
  for (const [key, column] of [
    ["notes", "notes"],
    ["paymentMethod", "payment_method"],
    ["paymentStatus", "payment_status"],
    ["paymentOrderId", "payment_order_id"],
    ["paymentCaptureId", "payment_capture_id"],
    ["customerName", "customer_name"],
    ["customerEmail", "customer_email"],
    ["customerPhone", "customer_phone"],
  ] as const) {
    if (patch[key] !== undefined) set(column, String(patch[key]));
  }
  for (const [key, column] of [
    ["shippingAddress", "shipping_address"],
    ["delivery", "delivery"],
    ["rx", "rx"],
  ] as const) {
    if (patch[key] !== undefined) set(column, JSON.stringify(patch[key] ?? {}));
  }
  for (const [key, column] of [
    ["subtotalCents", "subtotal_cents"],
    ["shippingCents", "shipping_cents"],
    ["taxCents", "tax_cents"],
    ["totalCents", "total_cents"],
  ] as const) {
    if (patch[key] !== undefined) set(column, num(patch[key], 0));
  }

  if (sets.length > 0) {
    sets.push("updated_at = CURRENT_TIMESTAMP(3)");
    values.push(id);
    await getPool().execute(`UPDATE orders SET ${sets.join(", ")} WHERE id = ?`, values);
  }
  return getOrder(id);
}

export async function deleteOrder(idOrReference: string | number): Promise<boolean> {
  const order = await getOrder(idOrReference);
  if (!order) return false;
  const [result] = await getPool().execute("DELETE FROM orders WHERE id = ?", [
    Number(order["id"]),
  ]);
  return affected(result) > 0;
}

function makeReference(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i += 1) suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  return `O2G-${new Date().getFullYear()}-${suffix}`;
}

/* ---------------------------------- users --------------------------------- */

export type UserRow = {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  createdAt: string;
};

function userFromRow(row: Row): UserRow {
  return {
    id: Number(row["id"]),
    name: String(row["name"] ?? ""),
    email: String(row["email"] ?? ""),
    phone: String(row["phone"] ?? ""),
    role: String(row["role"] ?? "customer"),
    status: String(row["status"] ?? "active"),
    createdAt: String(row["created_at"] ?? ""),
  };
}

export async function listUsers(): Promise<UserRow[]> {
  const rows = await query("SELECT * FROM users ORDER BY id DESC");
  return rows.map(userFromRow);
}

export async function createUser(input: Partial<UserRow>): Promise<UserRow> {
  const name = str(input.name, "").trim();
  const email = str(input.email, "").trim().toLowerCase();
  if (!name) throw new Error("Name is required.");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new Error("A valid email is required.");
  let result: unknown;
  try {
    [result] = await getPool().execute(
      "INSERT INTO users (name, email, phone, role, status) VALUES (?, ?, ?, ?, ?)",
      [
        name,
        email,
        str(input.phone, ""),
        str(input.role, "customer") || "customer",
        str(input.status, "active") || "active",
      ],
    );
  } catch (error) {
    translateDbError(error, "A user with that email already exists.");
  }
  const row = await queryOne("SELECT * FROM users WHERE id = ? LIMIT 1", [insertId(result)]);
  return userFromRow(row as Row);
}

export async function updateUser(id: number, input: Partial<UserRow>): Promise<UserRow | null> {
  const row = await queryOne("SELECT * FROM users WHERE id = ? LIMIT 1", [id]);
  if (!row) return null;
  const existing = userFromRow(row);
  const email =
    input.email !== undefined ? String(input.email).trim().toLowerCase() : existing.email;
  try {
    await getPool().execute(
      "UPDATE users SET name = ?, email = ?, phone = ?, role = ?, status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
      [
        str(input.name, existing.name),
        email,
        str(input.phone, existing.phone),
        str(input.role, existing.role),
        str(input.status, existing.status),
        id,
      ],
    );
  } catch (error) {
    translateDbError(error, "A user with that email already exists.");
  }
  const updated = await queryOne("SELECT * FROM users WHERE id = ? LIMIT 1", [id]);
  return updated ? userFromRow(updated) : null;
}

export async function deleteUser(id: number): Promise<boolean> {
  const [result] = await getPool().execute("DELETE FROM users WHERE id = ?", [id]);
  return affected(result) > 0;
}

/* ---------------------------------- auth ---------------------------------- */

function hashPassword(password: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${password}`).digest("hex");
}

export async function ensureDefaultAdmin(): Promise<void> {
  const row = await queryOne("SELECT username FROM admins WHERE username = ? LIMIT 1", ["admin"]);
  if (row) return;
  const salt = randomBytes(16).toString("hex");
  await getPool().execute(
    "INSERT INTO admins (username, password_hash, salt, role, is_active) VALUES (?, ?, ?, 'owner', 1)",
    ["admin", hashPassword("admin", salt), salt],
  );
}

export async function verifyAdmin(username: string, password: string): Promise<boolean> {
  await ensureDefaultAdmin();
  const row = await queryOne(
    "SELECT password_hash, salt, is_active FROM admins WHERE username = ? LIMIT 1",
    [username],
  );
  if (!row || Number(row["is_active"]) !== 1) return false;
  const expected = Buffer.from(String(row["password_hash"]), "hex");
  const actual = Buffer.from(hashPassword(password, String(row["salt"])), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export type AdminSessionMeta = { ip?: string; userAgent?: string };

export async function createAdminSession(
  username: string,
  meta: AdminSessionMeta = {},
): Promise<string> {
  const token = randomBytes(24).toString("hex");
  const expires = Date.now() + 7 * 24 * 60 * 60 * 1000;
  await getPool().execute(
    "INSERT INTO admin_sessions (token, username, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?)",
    [token, username, expires, (meta.ip ?? "").slice(0, 64), (meta.userAgent ?? "").slice(0, 255)],
  );
  return token;
}

export async function isAdminToken(token: string): Promise<boolean> {
  if (!token) return false;
  const row = await queryOne("SELECT expires_at FROM admin_sessions WHERE token = ? LIMIT 1", [
    token,
  ]);
  if (!row) return false;
  if (Number(row["expires_at"]) < Date.now()) {
    await deleteAdminSession(token);
    return false;
  }
  return true;
}

export async function deleteAdminSession(token: string): Promise<void> {
  if (!token) return;
  await getPool().execute("DELETE FROM admin_sessions WHERE token = ?", [token]);
}

export async function adminUsernameForToken(token: string): Promise<string | null> {
  if (!token) return null;
  const row = await queryOne(
    "SELECT username, expires_at FROM admin_sessions WHERE token = ? LIMIT 1",
    [token],
  );
  if (!row) return null;
  if (Number(row["expires_at"]) < Date.now()) {
    await deleteAdminSession(token);
    return null;
  }
  return String(row["username"]);
}

/* --------------------------------- helpers -------------------------------- */

export function str(value: unknown, fallback: string): string {
  if (value === undefined || value === null) return fallback;
  return String(value);
}

export function num(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value) {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      /* fall through */
    }
  }
  return [];
}

export function parseJsonObject(value: unknown): Row {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Row;
  if (typeof value === "string" && value) {
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Row) : {};
    } catch {
      /* fall through */
    }
  }
  return {};
}
