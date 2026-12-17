import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

/**
 * Local SQLite database for the O2 Go admin panel.
 *
 * The file lives in `data/o2go.sqlite` (gitignored) and is intentionally local
 * for now. When hosted database access is available, point O2GO_DB_PATH at the
 * mounted file or swap the driver behind this module.
 */
export const DB_PATH = process.env["O2GO_DB_PATH"] || path.join(process.cwd(), "data", "o2go.sqlite");

let db: DatabaseSync | undefined;

export function getDb(): DatabaseSync {
  if (db) return db;
  mkdirSync(path.dirname(DB_PATH), { recursive: true });
  db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  ensureSchema(db);
  return db;
}

export function ensureSchema(conn: DatabaseSync): void {
  conn.exec(`
    CREATE TABLE IF NOT EXISTS products (
      slug TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      brand TEXT NOT NULL,
      type TEXT NOT NULL,
      price REAL NOT NULL,
      image TEXT NOT NULL DEFAULT '',
      gallery TEXT NOT NULL DEFAULT '[]',
      tagline TEXT NOT NULL DEFAULT '',
      short TEXT NOT NULL DEFAULT '',
      weight REAL NOT NULL DEFAULT 0,
      settings TEXT NOT NULL DEFAULT '',
      max_setting INTEGER NOT NULL DEFAULT 0,
      battery TEXT NOT NULL DEFAULT '',
      battery_hours REAL NOT NULL DEFAULT 0,
      warranty TEXT NOT NULL DEFAULT '',
      noise TEXT NOT NULL DEFAULT '',
      faa INTEGER NOT NULL DEFAULT 0,
      sku TEXT NOT NULL DEFAULT '',
      delivery TEXT NOT NULL DEFAULT '',
      dimensions TEXT NOT NULL DEFAULT '',
      best_for TEXT NOT NULL DEFAULT '[]',
      included TEXT NOT NULL DEFAULT '[]',
      position INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS battery_options (
      product_slug TEXT NOT NULL REFERENCES products(slug) ON DELETE CASCADE,
      option_id TEXT NOT NULL,
      label TEXT NOT NULL,
      price REAL NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (product_slug, option_id)
    );

    CREATE TABLE IF NOT EXISTS accessories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      image TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      fits TEXT NOT NULL DEFAULT '[]',
      position INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS admins (
      username TEXT PRIMARY KEY,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'customer',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending',
      payment_method TEXT NOT NULL DEFAULT '',
      payment_status TEXT NOT NULL DEFAULT '',
      payment_order_id TEXT NOT NULL DEFAULT '',
      payment_capture_id TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL DEFAULT '',
      customer_email TEXT NOT NULL DEFAULT '',
      customer_phone TEXT NOT NULL DEFAULT '',
      shipping_address TEXT NOT NULL DEFAULT '{}',
      delivery TEXT NOT NULL DEFAULT '{}',
      rx TEXT NOT NULL DEFAULT '{}',
      subtotal_cents INTEGER NOT NULL DEFAULT 0,
      shipping_cents INTEGER NOT NULL DEFAULT 0,
      tax_cents INTEGER NOT NULL DEFAULT 0,
      total_cents INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      kind TEXT NOT NULL DEFAULT 'product',
      ref TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      qty INTEGER NOT NULL DEFAULT 1,
      unit_price_cents INTEGER NOT NULL DEFAULT 0,
      line_total_cents INTEGER NOT NULL DEFAULT 0,
      meta TEXT NOT NULL DEFAULT '{}'
    );
  `);

  // Migrate databases created before the payment-id columns existed.
  migrateColumns(conn, "orders", {
    payment_order_id: "TEXT NOT NULL DEFAULT ''",
    payment_capture_id: "TEXT NOT NULL DEFAULT ''",
  });
}

function migrateColumns(conn: DatabaseSync, table: string, columns: Record<string, string>): void {
  const existing = new Set(
    (conn.prepare(`PRAGMA table_info(${table})`).all() as Record<string, unknown>[]).map((row) =>
      String(row["name"]),
    ),
  );
  for (const [name, definition] of Object.entries(columns)) {
    if (!existing.has(name)) conn.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  }
}

/* ------------------------------ catalog rows ------------------------------ */

type Json = Record<string, unknown>;
type Row = Record<string, unknown>;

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

export function listProducts(): ProductRow[] {
  const conn = getDb();
  const rows = conn.prepare("SELECT * FROM products ORDER BY position, slug").all() as Row[];
  const optionRows = conn
    .prepare("SELECT * FROM battery_options ORDER BY product_slug, position, option_id")
    .all() as Row[];
  return rows.map((row) => productFromRow(row, optionRows));
}

export function getProduct(slug: string): ProductRow | null {
  const conn = getDb();
  const row = conn.prepare("SELECT * FROM products WHERE slug = ?").get(slug) as Row | undefined;
  if (!row) return null;
  const optionRows = conn
    .prepare("SELECT * FROM battery_options WHERE product_slug = ? ORDER BY position, option_id")
    .all(slug) as Row[];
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
    image: String(row["image"]),
    gallery: parseJsonArray(row["gallery"]),
    tagline: String(row["tagline"]),
    short: String(row["short"]),
    weight: Number(row["weight"]),
    settings: String(row["settings"]),
    maxSetting: Number(row["max_setting"]),
    battery: String(row["battery"]),
    batteryHours: Number(row["battery_hours"]),
    warranty: String(row["warranty"]),
    noise: String(row["noise"]),
    faa: Number(row["faa"]) === 1,
    sku: String(row["sku"]),
    delivery: String(row["delivery"]),
    dimensions: String(row["dimensions"]),
    bestFor: parseJsonArray(row["best_for"]),
    included: parseJsonArray(row["included"]),
    batteryOptions: optionRows
      .filter((o) => String(o["product_slug"]) === slug)
      .map((o) => ({
        id: String(o["option_id"]),
        label: String(o["label"]),
        price: Number(o["price"]),
      })),
  };
}

export function saveProduct(input: Partial<ProductRow> & { slug: string }): ProductRow {
  const conn = getDb();
  const slug = String(input.slug).trim();
  if (!slug) throw new Error("Product slug is required.");
  const existing = getProduct(slug);
  const merged: ProductRow = {
    slug,
    name: str(input.name, existing?.name ?? slug),
    brand: str(input.brand, existing?.brand ?? "oxygo"),
    type: input.type === "Home" || input.type === "Portable" ? input.type : (existing?.type ?? "Portable"),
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
    included: Array.isArray(input.included) ? input.included.map(String) : (existing?.included ?? []),
    batteryOptions: Array.isArray(input.batteryOptions)
      ? input.batteryOptions
      : (existing?.batteryOptions ?? []),
  };
  const positionRow = conn
    .prepare("SELECT COALESCE(MAX(position), -1) + 1 AS next FROM products")
    .get() as Row;
  const position = existing
    ? Number((conn.prepare("SELECT position FROM products WHERE slug = ?").get(slug) as Row)["position"])
    : Number(positionRow["next"]);
  conn
    .prepare(
      `INSERT INTO products (
        slug, name, brand, type, price, image, gallery, tagline, short, weight,
        settings, max_setting, battery, battery_hours, warranty, noise, faa, sku,
        delivery, dimensions, best_for, included, position
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET
        name = excluded.name, brand = excluded.brand, type = excluded.type,
        price = excluded.price, image = excluded.image, gallery = excluded.gallery,
        tagline = excluded.tagline, short = excluded.short, weight = excluded.weight,
        settings = excluded.settings, max_setting = excluded.max_setting,
        battery = excluded.battery, battery_hours = excluded.battery_hours,
        warranty = excluded.warranty, noise = excluded.noise, faa = excluded.faa,
        sku = excluded.sku, delivery = excluded.delivery, dimensions = excluded.dimensions,
        best_for = excluded.best_for, included = excluded.included, position = excluded.position`,
    )
    .run(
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
    );
  conn.prepare("DELETE FROM battery_options WHERE product_slug = ?").run(slug);
  const insertOption = conn.prepare(
    "INSERT INTO battery_options (product_slug, option_id, label, price, position) VALUES (?, ?, ?, ?, ?)",
  );
  merged.batteryOptions.forEach((option, index) => {
    insertOption.run(slug, option.id, option.label, option.price, index);
  });
  return merged;
}

export function deleteProduct(slug: string): boolean {
  const result = getDb().prepare("DELETE FROM products WHERE slug = ?").run(slug);
  return Number(result.changes) > 0;
}

export function listAccessories(): AccessoryRow[] {
  const rows = getDb().prepare("SELECT * FROM accessories ORDER BY position, id").all() as Row[];
  return rows.map((row) => ({
    id: String(row["id"]),
    name: String(row["name"]),
    price: Number(row["price"]),
    image: String(row["image"]),
    note: String(row["note"]),
    fits: parseJsonArray(row["fits"]),
  }));
}

export function saveAccessory(input: Partial<AccessoryRow> & { id: string }): AccessoryRow {
  const conn = getDb();
  const id = String(input.id).trim();
  if (!id) throw new Error("Accessory id is required.");
  const existing = listAccessories().find((a) => a.id === id);
  const merged: AccessoryRow = {
    id,
    name: str(input.name, existing?.name ?? id),
    price: num(input.price, existing?.price ?? 0),
    image: str(input.image, existing?.image ?? ""),
    note: str(input.note, existing?.note ?? ""),
    fits: Array.isArray(input.fits) ? input.fits.map(String) : (existing?.fits ?? []),
  };
  const positionRow = conn
    .prepare("SELECT COALESCE(MAX(position), -1) + 1 AS next FROM accessories")
    .get() as Row;
  const position = existing
    ? Number((conn.prepare("SELECT position FROM accessories WHERE id = ?").get(id) as Row)["position"])
    : Number(positionRow["next"]);
  conn
    .prepare(
      `INSERT INTO accessories (id, name, price, image, note, fits, position)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, price = excluded.price, image = excluded.image,
         note = excluded.note, fits = excluded.fits, position = excluded.position`,
    )
    .run(
      merged.id,
      merged.name,
      merged.price,
      merged.image,
      merged.note,
      JSON.stringify(merged.fits),
      position,
    );
  return merged;
}

export function deleteAccessory(id: string): boolean {
  const result = getDb().prepare("DELETE FROM accessories WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}

/* --------------------------------- orders --------------------------------- */

export const ORDER_STATUSES = ["pending", "confirmed", "cancelled", "error", "shipped", "delivered"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === "string" && (ORDER_STATUSES as readonly string[]).includes(value);
}

export function listOrders(filter?: { status?: string }): Record<string, unknown>[] {
  const conn = getDb();
  const rows =
    filter?.status && filter.status !== "all"
      ? (conn.prepare("SELECT * FROM orders WHERE status = ? ORDER BY id DESC").all(filter.status) as Row[])
      : (conn.prepare("SELECT * FROM orders ORDER BY id DESC").all() as Row[]);
  const allItems = conn.prepare("SELECT * FROM order_items ORDER BY id").all() as Row[];
  return rows.map((row) => orderFromRow(row, allItems));
}

export function getOrder(idOrReference: string | number): Record<string, unknown> | null {
  const conn = getDb();
  const byId = typeof idOrReference === "number" || /^\d+$/.test(String(idOrReference));
  const row = byId
    ? (conn.prepare("SELECT * FROM orders WHERE id = ?").get(Number(idOrReference)) as Row | undefined)
    : (conn.prepare("SELECT * FROM orders WHERE reference = ?").get(String(idOrReference)) as Row | undefined);
  if (!row) return null;
  const items = conn.prepare("SELECT * FROM order_items WHERE order_id = ? ORDER BY id").all(Number(row["id"])) as Row[];
  return orderFromRow(row, items);
}

function orderFromRow(row: Row, items: Row[]): Record<string, unknown> {
  const id = Number(row["id"]);
  return {
    id,
    reference: String(row["reference"]),
    status: String(row["status"]),
    paymentMethod: String(row["payment_method"]),
    paymentStatus: String(row["payment_status"]),
    paymentOrderId: String(row["payment_order_id"] ?? ""),
    paymentCaptureId: String(row["payment_capture_id"] ?? ""),
    customerName: String(row["customer_name"]),
    customerEmail: String(row["customer_email"]),
    customerPhone: String(row["customer_phone"]),
    shippingAddress: parseJsonObject(row["shipping_address"]),
    delivery: parseJsonObject(row["delivery"]),
    rx: parseJsonObject(row["rx"]),
    subtotalCents: Number(row["subtotal_cents"]),
    shippingCents: Number(row["shipping_cents"]),
    taxCents: Number(row["tax_cents"]),
    totalCents: Number(row["total_cents"]),
    notes: String(row["notes"]),
    createdAt: String(row["created_at"]),
    updatedAt: String(row["updated_at"]),
    items: items
      .filter((item) => Number(item["order_id"]) === id)
      .map((item) => ({
        id: Number(item["id"]),
        kind: String(item["kind"]),
        ref: String(item["ref"]),
        name: String(item["name"]),
        qty: Number(item["qty"]),
        unitPriceCents: Number(item["unit_price_cents"]),
        lineTotalCents: Number(item["line_total_cents"]),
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

export function createOrder(input: NewOrderInput): Record<string, unknown> {
  const conn = getDb();
  const reference = (input.reference ?? "").trim() || makeReference();
  const existing = conn.prepare("SELECT id FROM orders WHERE reference = ?").get(reference) as Row | undefined;
  if (existing) return getOrder(Number(existing["id"])) as Record<string, unknown>;
  const status = isOrderStatus(input.status) ? input.status : "pending";
  const items = Array.isArray(input.items) ? input.items : [];
  const subtotalCents =
    input.subtotalCents ?? items.reduce((sum, item) => sum + num(item.lineTotalCents, 0), 0);
  const totalCents = input.totalCents ?? subtotalCents + num(input.shippingCents, 0) + num(input.taxCents, 0);
  const result = conn
    .prepare(
      `INSERT INTO orders (
        reference, status, payment_method, payment_status, payment_order_id, payment_capture_id,
        customer_name, customer_email, customer_phone, shipping_address, delivery, rx,
        subtotal_cents, shipping_cents, tax_cents, total_cents, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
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
    );
  const orderId = Number(result.lastInsertRowid);
  const insertItem = conn.prepare(
    `INSERT INTO order_items (order_id, kind, ref, name, qty, unit_price_cents, line_total_cents, meta)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const item of items) {
    const qty = Math.max(1, num(item.qty, 1));
    const unit = num(item.unitPriceCents, 0);
    insertItem.run(
      orderId,
      str(item.kind, "product"),
      str(item.ref, ""),
      str(item.name, "Item"),
      qty,
      unit,
      num(item.lineTotalCents, unit * qty),
      JSON.stringify(item.meta ?? {}),
    );
  }
  return getOrder(orderId) as Record<string, unknown>;
}

export function updateOrderStatus(idOrReference: string | number, status: string): Record<string, unknown> | null {
  if (!isOrderStatus(status)) throw new Error("Invalid order status.");
  const conn = getDb();
  const order = getOrder(idOrReference);
  if (!order) return null;
  conn
    .prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?")
    .run(status, Number(order["id"]));
  return getOrder(Number(order["id"]));
}

export function updateOrder(idOrReference: string | number, patch: Record<string, unknown>): Record<string, unknown> | null {
  const conn = getDb();
  const order = getOrder(idOrReference);
  if (!order) return null;
  const id = Number(order["id"]);

  const sets: string[] = [];
  const values: (string | number)[] = [];
  const set = (column: string, value: string | number) => {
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
    sets.push("updated_at = datetime('now')");
    values.push(id);
    conn.prepare(`UPDATE orders SET ${sets.join(", ")} WHERE id = ?`).run(...values);
  }
  return getOrder(id);
}

export function deleteOrder(idOrReference: string | number): boolean {
  const order = getOrder(idOrReference);
  if (!order) return false;
  const result = getDb().prepare("DELETE FROM orders WHERE id = ?").run(Number(order["id"]));
  return Number(result.changes) > 0;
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

export function listUsers(): UserRow[] {
  const rows = getDb().prepare("SELECT * FROM users ORDER BY id DESC").all() as Row[];
  return rows.map((row) => ({
    id: Number(row["id"]),
    name: String(row["name"]),
    email: String(row["email"]),
    phone: String(row["phone"]),
    role: String(row["role"]),
    status: String(row["status"]),
    createdAt: String(row["created_at"]),
  }));
}

export function createUser(input: Partial<UserRow>): UserRow {
  const name = str(input.name, "").trim();
  const email = str(input.email, "").trim().toLowerCase();
  if (!name) throw new Error("Name is required.");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("A valid email is required.");
  const result = getDb()
    .prepare("INSERT INTO users (name, email, phone, role, status) VALUES (?, ?, ?, ?, ?)")
    .run(name, email, str(input.phone, ""), str(input.role, "customer") || "customer", str(input.status, "active") || "active");
  const id = Number(result.lastInsertRowid);
  return listUsers().find((u) => u.id === id) as UserRow;
}

export function updateUser(id: number, input: Partial<UserRow>): UserRow | null {
  const existing = listUsers().find((u) => u.id === id);
  if (!existing) return null;
  const email = input.email !== undefined ? String(input.email).trim().toLowerCase() : existing.email;
  getDb()
    .prepare("UPDATE users SET name = ?, email = ?, phone = ?, role = ?, status = ? WHERE id = ?")
    .run(
      str(input.name, existing.name),
      email,
      str(input.phone, existing.phone),
      str(input.role, existing.role),
      str(input.status, existing.status),
      id,
    );
  return listUsers().find((u) => u.id === id) ?? null;
}

export function deleteUser(id: number): boolean {
  const result = getDb().prepare("DELETE FROM users WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}

/* ---------------------------------- auth ---------------------------------- */

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

function hashPassword(password: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${password}`).digest("hex");
}

export function ensureDefaultAdmin(): void {
  const conn = getDb();
  const row = conn.prepare("SELECT username FROM admins WHERE username = ?").get("admin") as Row | undefined;
  if (row) return;
  const salt = randomBytes(16).toString("hex");
  conn
    .prepare("INSERT INTO admins (username, password_hash, salt) VALUES (?, ?, ?)")
    .run("admin", hashPassword("admin", salt), salt);
}

export function verifyAdmin(username: string, password: string): boolean {
  ensureDefaultAdmin();
  const row = getDb().prepare("SELECT password_hash, salt FROM admins WHERE username = ?").get(username) as Row | undefined;
  if (!row) return false;
  const expected = Buffer.from(String(row["password_hash"]), "hex");
  const actual = Buffer.from(hashPassword(password, String(row["salt"])), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function createAdminSession(username: string): string {
  const token = randomBytes(24).toString("hex");
  const expires = Date.now() + 7 * 24 * 60 * 60 * 1000;
  getDb().prepare("INSERT INTO admin_sessions (token, username, expires_at) VALUES (?, ?, ?)").run(token, username, expires);
  return token;
}

export function isAdminToken(token: string): boolean {
  if (!token) return false;
  const row = getDb().prepare("SELECT expires_at FROM admin_sessions WHERE token = ?").get(token) as Row | undefined;
  if (!row) return false;
  if (Number(row["expires_at"]) < Date.now()) {
    getDb().prepare("DELETE FROM admin_sessions WHERE token = ?").run(token);
    return false;
  }
  return true;
}

export function deleteAdminSession(token: string): void {
  if (!token) return;
  getDb().prepare("DELETE FROM admin_sessions WHERE token = ?").run(token);
}

export function adminUsernameForToken(token: string): string | null {
  if (!token) return null;
  const row = getDb().prepare("SELECT username, expires_at FROM admin_sessions WHERE token = ?").get(token) as Row | undefined;
  if (!row) return null;
  if (Number(row["expires_at"]) < Date.now()) {
    deleteAdminSession(token);
    return null;
  }
  return String(row["username"]);
}

/* --------------------------------- helpers -------------------------------- */

function str(value: unknown, fallback: string): string {
  if (value === undefined || value === null) return fallback;
  return String(value);
}

function num(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== "string" || !value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function parseJsonObject(value: unknown): Json {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Json;
  if (typeof value !== "string" || !value) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Json) : {};
  } catch {
    return {};
  }
}
