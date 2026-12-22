/**
 * MariaDB (Hostinger) database layer for the O2 Go storefront + admin panel.
 *
 * Connection settings come from the environment (see `.env.example`):
 *   DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, DB_SSL
 *
 * `.env` at the repo root is loaded automatically when present (gitignored).
 * All helpers are async because the driver is `mysql2/promise`. Schema lives
 * in `db/schema.sql`.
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
const DB_PASS = process.env["DB_PASSWORD"] || "";
export const DB_NAME = process.env["DB_NAME"] || "o2go";
export const DB_SSL = process.env["DB_SSL"] === "1";

let pool: mysql.Pool | undefined;

export function getPool(): mysql.Pool {
  if (pool) return pool;
  pool = mysql.createPool({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASS,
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

export type Row = Record<string, unknown>;
export type Param = string | number | null;

export async function query(sql: string, params: Param[] = []): Promise<Row[]> {
  const [rows] = await getPool().execute(sql, params);
  return rows as Row[];
}

export async function queryOne(sql: string, params: Param[] = []): Promise<Row | undefined> {
  const rows = await query(sql, params);
  return rows[0];
}

export function affected(result: unknown): number {
  const header = result as { affectedRows?: number } | undefined;
  return Number(header?.affectedRows ?? 0);
}

export function insertId(result: unknown): number {
  const header = result as { insertId?: number } | undefined;
  return Number(header?.insertId ?? 0);
}

export function translateDbError(error: unknown, duplicateMessage?: string): never {
  const code = (error as { code?: string } | undefined)?.code;
  if (duplicateMessage && code === "ER_DUP_ENTRY") throw new Error(duplicateMessage);
  throw error;
}

/** HTTP-aware error the API routes turn into a JSON error response. */
export class HttpError extends Error {
  status: number;
  extra: Record<string, unknown> | undefined;
  constructor(message: string, status = 400, extra?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>): never {
  throw new HttpError(message, status, extra);
}

/* --------------------------------- helpers ------------------------------- */

export function str(value: unknown, fallback: string): string {
  if (value === undefined || value === null) return fallback;
  return String(value);
}

export function num(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function hasOwn(input: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(input, key);
}

function fieldStr(input: Record<string, unknown>, key: string, fallback: string): string {
  return hasOwn(input, key) ? str(input[key], fallback) : fallback;
}

function nullableNum(input: Record<string, unknown>, key: string, fallback: number | null): number | null {
  if (!hasOwn(input, key)) return fallback;
  const value = input[key];
  if (value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function nullableInt(input: Record<string, unknown>, key: string, fallback: number | null): number | null {
  const n = nullableNum(input, key, fallback);
  return n === null ? null : Math.trunc(n);
}

function nullableDate(input: Record<string, unknown>, key: string, fallback: string | null): string | null {
  if (!hasOwn(input, key)) return fallback;
  const raw = str(input[key], "").trim();
  if (!raw) return null;
  return raw.replace("T", " ").slice(0, 19);
}

function boolOf(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const text = String(value).toLowerCase();
  return text === "1" || text === "true" || text === "yes" || text === "on";
}

export function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      /* ignore invalid JSON */
    }
  }
  return [];
}

export function parseJsonObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === "string" && value) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      /* ignore invalid JSON */
    }
  }
  return {};
}

export function parseJsonAny(value: unknown): unknown {
  if (typeof value !== "string") return value ?? null;
  if (value === "") return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

/* ------------------------------ catalog rows ------------------------------ */

export type ProductBatteryOption = {
  id: string;
  label: string;
  price: number;
  sku: string;
  stockStatus: string;
  isActive: boolean;
};

export type ProductRow = {
  slug: string;
  name: string;
  brand: string;
  type: "Portable" | "Home";
  price: number;
  listPrice: number | null;
  salePrice: number | null;
  saleStartsAt: string | null;
  saleEndsAt: string | null;
  image: string;
  gallery: string[];
  tagline: string;
  short: string;
  description: string;
  weight: number;
  settings: string;
  maxSetting: number;
  battery: string;
  batteryHours: number;
  warranty: string;
  noise: string;
  faa: boolean;
  sku: string;
  gtin: string;
  mpn: string;
  delivery: string;
  dimensions: string;
  bestFor: string[];
  included: string[];
  batteryOptions: ProductBatteryOption[];
  status: string;
  position: number;
  requiresRx: boolean;
  inventoryBehavior: string;
  stockStatus: string;
  purchaseLimit: number | null;
  supplierRef: string;
  supplierCost: number | null;
  seoTitle: string;
  seoDescription: string;
  canonicalPolicy: string;
  indexStatus: string;
  createdAt: string;
  updatedAt: string;
};

export type AccessoryRow = {
  id: string;
  name: string;
  price: number;
  image: string;
  note: string;
  fits: string[];
};

const STATUS_VALUES = ["draft", "published", "archived"];
const INVENTORY_VALUES = ["supplier_on_demand", "in_stock", "backorder", "preorder", "discontinued"];
const STOCK_VALUES = ["available", "lead_time", "backorder", "unavailable"];
const VARIANT_STOCK_VALUES = ["in_stock", "out_of_stock", "backorder"];
const CANONICAL_VALUES = ["self", "parent", "none"];
const INDEX_VALUES = ["index", "noindex"];

function productFromRow(row: Row, optionRows: Row[]): ProductRow {
  const slug = String(row["slug"]);
  return {
    slug,
    name: String(row["name"] ?? ""),
    brand: String(row["brand"] ?? ""),
    type: String(row["type"] ?? "Portable") === "Home" ? "Home" : "Portable",
    price: Number(row["price"] ?? 0),
    listPrice: row["list_price"] !== null && row["list_price"] !== undefined ? Number(row["list_price"]) : null,
    salePrice: row["sale_price"] !== null && row["sale_price"] !== undefined ? Number(row["sale_price"]) : null,
    saleStartsAt: row["price_effective_from"] ? String(row["price_effective_from"]) : null,
    saleEndsAt: row["price_effective_to"] ? String(row["price_effective_to"]) : null,
    image: String(row["image"] ?? ""),
    gallery: parseJsonArray(row["gallery"]),
    tagline: String(row["tagline"] ?? ""),
    short: String(row["short"] ?? ""),
    description: String(row["description"] ?? ""),
    weight: Number(row["weight"] ?? 0),
    settings: String(row["settings"] ?? ""),
    maxSetting: Number(row["max_setting"] ?? 0),
    battery: String(row["battery"] ?? ""),
    batteryHours: Number(row["battery_hours"] ?? 0),
    warranty: String(row["warranty"] ?? ""),
    noise: String(row["noise"] ?? ""),
    faa: Number(row["faa"] ?? 0) === 1 || row["faa"] === true,
    sku: String(row["sku"] ?? ""),
    gtin: String(row["gtin"] ?? ""),
    mpn: String(row["mpn"] ?? ""),
    delivery: String(row["delivery"] ?? ""),
    dimensions: String(row["dimensions"] ?? ""),
    bestFor: parseJsonArray(row["best_for"]),
    included: parseJsonArray(row["included"]),
    batteryOptions: optionRows
      .filter((o) => String(o["product_slug"]) === slug)
      .map((o) => ({
        id: String(o["variant_code"] ?? ""),
        label: String(o["label"] ?? ""),
        price: Number(o["price"] ?? 0),
        sku: String(o["sku"] ?? ""),
        stockStatus: String(o["stock_status"] ?? "in_stock"),
        isActive: Number(o["is_active"] ?? 1) === 1,
      })),
    status: String(row["status"] ?? "published") || "published",
    position: Number(row["position"] ?? 0),
    requiresRx: Number(row["requires_rx"] ?? 1) === 1,
    inventoryBehavior: String(row["inventory_behavior"] ?? "supplier_on_demand") || "supplier_on_demand",
    stockStatus: String(row["stock_status"] ?? "available") || "available",
    purchaseLimit:
      row["purchase_limit"] !== null && row["purchase_limit"] !== undefined
        ? Number(row["purchase_limit"])
        : null,
    supplierRef: String(row["supplier_ref"] ?? ""),
    supplierCost:
      row["supplier_cost"] !== null && row["supplier_cost"] !== undefined
        ? Number(row["supplier_cost"])
        : null,
    seoTitle: String(row["seo_title"] ?? ""),
    seoDescription: String(row["seo_description"] ?? ""),
    canonicalPolicy: String(row["canonical_policy"] ?? "self") || "self",
    indexStatus: String(row["index_status"] ?? "index") || "index",
    createdAt: String(row["created_at"] ?? ""),
    updatedAt: String(row["updated_at"] ?? ""),
  };
}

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

export async function saveProduct(
  input: Record<string, unknown>,
): Promise<ProductRow> {
  let slug = str(input["slug"], "").trim().toLowerCase();
  if (!slug) fail("Product slug is required.", 400);
  slug = slug.replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  if (!slug) fail("Product slug must contain letters or digits.", 400);

  const existing = await getProduct(slug);
  const merged: ProductRow = {
    slug,
    name: fieldStr(input, "name", existing?.name ?? slug),
    brand: fieldStr(input, "brand", existing?.brand ?? "oxygo"),
    type:
      input["type"] === "Home" || input["type"] === "Portable"
        ? input["type"]
        : (existing?.type ?? "Portable"),
    price: hasOwn(input, "price") ? num(input["price"], 0) : (existing?.price ?? 0),
    listPrice: nullableNum(input, "listPrice", existing?.listPrice ?? null),
    salePrice: nullableNum(input, "salePrice", existing?.salePrice ?? null),
    saleStartsAt: nullableDate(input, "saleStartsAt", existing?.saleStartsAt ?? null),
    saleEndsAt: nullableDate(input, "saleEndsAt", existing?.saleEndsAt ?? null),
    image: fieldStr(input, "image", existing?.image ?? ""),
    gallery: Array.isArray(input["gallery"])
      ? (input["gallery"] as unknown[]).map(String)
      : (existing?.gallery ?? []),
    tagline: fieldStr(input, "tagline", existing?.tagline ?? ""),
    short: fieldStr(input, "short", existing?.short ?? ""),
    description: fieldStr(input, "description", existing?.description ?? ""),
    weight: hasOwn(input, "weight") ? num(input["weight"], 0) : (existing?.weight ?? 0),
    settings: fieldStr(input, "settings", existing?.settings ?? ""),
    maxSetting: hasOwn(input, "maxSetting")
      ? Math.trunc(num(input["maxSetting"], 0))
      : (existing?.maxSetting ?? 0),
    battery: fieldStr(input, "battery", existing?.battery ?? ""),
    batteryHours: hasOwn(input, "batteryHours")
      ? num(input["batteryHours"], 0)
      : (existing?.batteryHours ?? 0),
    warranty: fieldStr(input, "warranty", existing?.warranty ?? ""),
    noise: fieldStr(input, "noise", existing?.noise ?? ""),
    faa: hasOwn(input, "faa") ? boolOf(input["faa"], false) : (existing?.faa ?? false),
    sku: fieldStr(input, "sku", existing?.sku ?? ""),
    gtin: fieldStr(input, "gtin", existing?.gtin ?? ""),
    mpn: fieldStr(input, "mpn", existing?.mpn ?? ""),
    delivery: fieldStr(input, "delivery", existing?.delivery ?? ""),
    dimensions: fieldStr(input, "dimensions", existing?.dimensions ?? ""),
    bestFor: Array.isArray(input["bestFor"])
      ? (input["bestFor"] as unknown[]).map(String)
      : (existing?.bestFor ?? []),
    included: Array.isArray(input["included"])
      ? (input["included"] as unknown[]).map(String)
      : (existing?.included ?? []),
    batteryOptions: [],
    status:
      typeof input["status"] === "string" && STATUS_VALUES.includes(input["status"])
        ? input["status"]
        : (existing?.status ?? "published"),
    position: existing?.position ?? 0,
    requiresRx: hasOwn(input, "requiresRx")
      ? boolOf(input["requiresRx"], true)
      : (existing?.requiresRx ?? true),
    inventoryBehavior:
      typeof input["inventoryBehavior"] === "string" &&
      INVENTORY_VALUES.includes(input["inventoryBehavior"])
        ? input["inventoryBehavior"]
        : (existing?.inventoryBehavior ?? "supplier_on_demand"),
    stockStatus:
      typeof input["stockStatus"] === "string" && STOCK_VALUES.includes(input["stockStatus"])
        ? input["stockStatus"]
        : (existing?.stockStatus ?? "available"),
    purchaseLimit:
      hasOwn(input, "purchaseLimit")
        ? input["purchaseLimit"] === null || input["purchaseLimit"] === ""
          ? null
          : Math.max(1, Math.trunc(num(input["purchaseLimit"], 1)))
        : (existing?.purchaseLimit ?? null),
    supplierRef: fieldStr(input, "supplierRef", existing?.supplierRef ?? ""),
    supplierCost: nullableNum(input, "supplierCost", existing?.supplierCost ?? null),
    seoTitle: fieldStr(input, "seoTitle", existing?.seoTitle ?? ""),
    seoDescription: fieldStr(input, "seoDescription", existing?.seoDescription ?? ""),
    canonicalPolicy:
      typeof input["canonicalPolicy"] === "string" && CANONICAL_VALUES.includes(input["canonicalPolicy"])
        ? input["canonicalPolicy"]
        : (existing?.canonicalPolicy ?? "self"),
    indexStatus:
      typeof input["indexStatus"] === "string" && INDEX_VALUES.includes(input["indexStatus"])
        ? input["indexStatus"]
        : (existing?.indexStatus ?? "index"),
    createdAt: existing?.createdAt ?? "",
    updatedAt: existing?.updatedAt ?? "",
  };

  if (Array.isArray(input["batteryOptions"])) {
    for (const raw of input["batteryOptions"] as unknown[]) {
      if (!raw || typeof raw !== "object") continue;
      const option = raw as Record<string, unknown>;
      const stock = str(option["stockStatus"], "in_stock");
      merged.batteryOptions.push({
        id: str(option["id"], ""),
        label: str(option["label"], ""),
        price: num(option["price"], 0),
        sku: str(option["sku"], ""),
        stockStatus: VARIANT_STOCK_VALUES.includes(stock) ? stock : "in_stock",
        isActive: boolOf(option["isActive"], true),
      });
    }
  } else if (existing) {
    merged.batteryOptions = existing.batteryOptions;
  }

  // Brand has a FK to `brands(slug)`; auto-register a minimal brand row so the
  // admin panel can introduce new brands without a separate step.
  await getPool().execute(
    `INSERT IGNORE INTO brands (slug, name, about, position, is_published)
     VALUES (?, ?, '', 0, 1)`,
    [merged.brand.slice(0, 80), merged.brand.slice(0, 120)],
  );

  let position = existing?.position ?? 0;
  if (!existing) {
    const nextRow = await queryOne("SELECT COALESCE(MAX(position), -1) + 1 AS next FROM products");
    position = Number(nextRow?.["next"] ?? 0);
    merged.position = position;
  }

  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `INSERT INTO products (
         slug, name, brand, type, price, list_price, sale_price, price_effective_from, price_effective_to,
         image, gallery, tagline, short, description, weight,
         settings, max_setting, battery, battery_hours, warranty, noise, faa, sku, gtin, mpn,
         delivery, dimensions, best_for, included, position, status,
         requires_rx, inventory_behavior, stock_status, purchase_limit,
         supplier_ref, supplier_cost, seo_title, seo_description, canonical_policy, index_status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         name = VALUES(name), brand = VALUES(brand), type = VALUES(type),
         price = VALUES(price), list_price = VALUES(list_price), sale_price = VALUES(sale_price),
         price_effective_from = VALUES(price_effective_from), price_effective_to = VALUES(price_effective_to),
         image = VALUES(image), gallery = VALUES(gallery),
         tagline = VALUES(tagline), short = VALUES(short), description = VALUES(description), weight = VALUES(weight),
         settings = VALUES(settings), max_setting = VALUES(max_setting),
         battery = VALUES(battery), battery_hours = VALUES(battery_hours),
         warranty = VALUES(warranty), noise = VALUES(noise), faa = VALUES(faa),
         sku = VALUES(sku), gtin = VALUES(gtin), mpn = VALUES(mpn),
         delivery = VALUES(delivery), dimensions = VALUES(dimensions),
         best_for = VALUES(best_for), included = VALUES(included), position = VALUES(position),
         status = VALUES(status), requires_rx = VALUES(requires_rx),
         inventory_behavior = VALUES(inventory_behavior), stock_status = VALUES(stock_status),
         purchase_limit = VALUES(purchase_limit), supplier_ref = VALUES(supplier_ref),
         supplier_cost = VALUES(supplier_cost), seo_title = VALUES(seo_title),
         seo_description = VALUES(seo_description), canonical_policy = VALUES(canonical_policy),
         index_status = VALUES(index_status)`,
      [
        merged.slug,
        merged.name,
        merged.brand,
        merged.type,
        merged.price,
        merged.listPrice,
        merged.salePrice,
        merged.saleStartsAt,
        merged.saleEndsAt,
        merged.image,
        JSON.stringify(merged.gallery),
        merged.tagline,
        merged.short,
        merged.description,
        merged.weight,
        merged.settings,
        merged.maxSetting,
        merged.battery,
        merged.batteryHours,
        merged.warranty,
        merged.noise,
        merged.faa ? 1 : 0,
        merged.sku,
        merged.gtin,
        merged.mpn,
        merged.delivery,
        merged.dimensions,
        JSON.stringify(merged.bestFor),
        JSON.stringify(merged.included),
        position,
        merged.status,
        merged.requiresRx ? 1 : 0,
        merged.inventoryBehavior,
        merged.stockStatus,
        merged.purchaseLimit,
        merged.supplierRef,
        merged.supplierCost,
        merged.seoTitle,
        merged.seoDescription,
        merged.canonicalPolicy,
        merged.indexStatus,
      ],
    );
    await conn.execute("DELETE FROM product_variants WHERE product_slug = ?", [slug]);
    for (let index = 0; index < merged.batteryOptions.length; index += 1) {
      const option = merged.batteryOptions[index]!;
      await conn.execute(
        `INSERT INTO product_variants
           (product_slug, variant_code, label, price, sku, stock_status, is_active, position)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          slug,
          option.id,
          option.label,
          option.price,
          option.sku !== "" ? option.sku : null,
          option.stockStatus,
          option.isActive ? 1 : 0,
          index,
        ],
      );
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    translateDbError(error, "A product with that SKU already exists.");
  } finally {
    conn.release();
  }
  return (await getProduct(slug)) ?? merged;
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

export async function saveAccessory(input: Record<string, unknown>): Promise<AccessoryRow> {
  const id = str(input["id"], "").trim();
  if (!id) fail("Accessory id is required.", 400);
  const existing = (await listAccessories()).find((a) => a.id === id);
  const merged: AccessoryRow = {
    id,
    name: fieldStr(input, "name", existing?.name ?? id),
    price: hasOwn(input, "price") ? num(input["price"], 0) : (existing?.price ?? 0),
    image: fieldStr(input, "image", existing?.image ?? ""),
    note: fieldStr(input, "note", existing?.note ?? ""),
    fits: Array.isArray(input["fits"])
      ? (input["fits"] as unknown[]).map(String)
      : (existing?.fits ?? []),
  };
  let position = 0;
  if (existing) {
    const row = await queryOne("SELECT position FROM accessories WHERE id = ? LIMIT 1", [id]);
    position = Number(row?.["position"] ?? 0);
  } else {
    const nextRow = await queryOne("SELECT COALESCE(MAX(position), -1) + 1 AS next FROM accessories");
    position = Number(nextRow?.["next"] ?? 0);
  }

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
    translateDbError(error, "Could not save accessory.");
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

export const FULFILLMENT_STATUSES = [
  "unfulfilled",
  "processing",
  "shipped",
  "delivered",
  "returned",
  "cancelled",
] as const;

export const RX_STATUSES = [
  "not_required",
  "pending",
  "approved",
  "rejected",
  "needs_clarification",
  "expired",
  "revoked",
] as const;

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === "string" && (ORDER_STATUSES as readonly string[]).includes(value);
}

function orderFromRow(row: Row, items: Row[]): Record<string, unknown> {
  const id = Number(row["id"]);
  return {
    id,
    reference: String(row["reference"] ?? ""),
    status: String(row["status"] ?? ""),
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
    fulfillmentStatus: String(row["fulfillment_status"] ?? "unfulfilled"),
    rxStatus: String(row["rx_status"] ?? "pending"),
    userId:
      row["user_id"] !== null && row["user_id"] !== undefined ? Number(row["user_id"]) : null,
    source: String(row["source"] ?? "website"),
    cancelledAt: row["cancelled_at"] !== null && row["cancelled_at"] !== undefined ? String(row["cancelled_at"]) : null,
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
        requiresRx: Number(item["requires_rx"] ?? 0) === 1,
        meta: parseJsonObject(item["meta"]),
      })),
  };
}

export async function listOrders(filter?: { status?: string }): Promise<Record<string, unknown>[]> {
  const rows =
    filter?.status && filter.status !== "all"
      ? await query("SELECT * FROM orders WHERE status = ? ORDER BY id DESC", [filter.status])
      : await query("SELECT * FROM orders ORDER BY id DESC");
  const allItems = await query("SELECT * FROM order_items ORDER BY id");
  return rows.map((row) => orderFromRow(row, allItems));
}

export async function findOrderRow(
  idOrReference: string | number,
): Promise<Row | undefined> {
  const text = String(idOrReference).trim();
  if (!text) return undefined;
  return /^\d+$/.test(text)
    ? await queryOne("SELECT * FROM orders WHERE id = ? LIMIT 1", [Number(text)])
    : await queryOne("SELECT * FROM orders WHERE reference = ? LIMIT 1", [text]);
}

export async function getOrder(
  idOrReference: string | number,
): Promise<Record<string, unknown> | null> {
  const row = await findOrderRow(idOrReference);
  if (!row) return null;
  const items = await query("SELECT * FROM order_items WHERE order_id = ? ORDER BY id", [
    Number(row["id"]),
  ]);
  return orderFromRow(row, items);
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
  discountCents?: number;
  shippingCents?: number;
  taxCents?: number;
  totalCents?: number;
  couponCode?: string;
  fulfillmentStatus?: string;
  rxStatus?: string;
  userId?: number | null;
  notes?: string;
  items?: {
    kind?: string;
    ref?: string;
    name?: string;
    qty?: number;
    unitPriceCents?: number;
    lineTotalCents?: number;
    requiresRx?: boolean;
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
  const discountCents = num(input.discountCents, 0);
  const shippingCents = num(input.shippingCents, 0);
  const taxCents = num(input.taxCents, 0);
  const totalCents = input.totalCents ?? subtotalCents - discountCents + shippingCents + taxCents;

  const conn = await getPool().getConnection();
  let orderId = 0;
  try {
    await conn.beginTransaction();
    const [result] = await conn.execute(
      `INSERT INTO orders (
         reference, status, payment_method, payment_status, payment_order_id, payment_capture_id,
         customer_name, customer_email, customer_phone, shipping_address, delivery, rx,
         subtotal_cents, discount_cents, shipping_cents, tax_cents, total_cents, coupon_code,
         fulfillment_status, rx_status, user_id, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        discountCents,
        shippingCents,
        taxCents,
        totalCents,
        str(input.couponCode, "").toUpperCase(),
        FULFILLMENT_STATUSES.includes(
          str(input.fulfillmentStatus, "unfulfilled") as (typeof FULFILLMENT_STATUSES)[number],
        )
          ? str(input.fulfillmentStatus, "unfulfilled")
          : "unfulfilled",
        RX_STATUSES.includes(str(input.rxStatus, "pending") as (typeof RX_STATUSES)[number])
          ? str(input.rxStatus, "pending")
          : "pending",
        input.userId ?? null,
        str(input.notes, ""),
      ],
    );
    orderId = insertId(result);
    let requiresAnyRx = false;
    for (const item of items) {
      const qty = Math.max(1, num(item.qty, 1));
      const unit = num(item.unitPriceCents, 0);
      const kind = str(item.kind, "product");
      const ref = str(item.ref, "");
      let lineRequiresRx = item.requiresRx === true;
      if (item.requiresRx === undefined) {
        if (kind === "product") {
          const [rxRows] = await conn.execute(
            "SELECT requires_rx FROM products WHERE slug = ? LIMIT 1",
            [ref],
          );
          const first = (rxRows as Row[])[0];
          lineRequiresRx = first === undefined ? true : Number(first["requires_rx"] ?? 1) === 1;
        } else {
          lineRequiresRx = false;
        }
      }
      if (lineRequiresRx) requiresAnyRx = true;
      await conn.execute(
        `INSERT INTO order_items
           (order_id, kind, ref, name, qty, unit_price_cents, line_total_cents, requires_rx, meta)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          kind,
          ref,
          str(item.name, "Item"),
          qty,
          unit,
          num(item.lineTotalCents, unit * qty),
          lineRequiresRx ? 1 : 0,
          JSON.stringify(item.meta ?? {}),
        ],
      );
    }
    // Open a prescription review case for every prescription-only order so the
    // admin Rx queue is backed by real rows (same behaviour as the PHP API).
    if (requiresAnyRx) {
      await conn.execute("UPDATE orders SET rx_status = 'pending' WHERE id = ?", [orderId]);
      const [rxResult] = await conn.execute(
        "INSERT INTO rx_cases (order_id, order_item_id, status, submitted_at) VALUES (?, NULL, 'pending', NOW())",
        [orderId],
      );
      const rxCaseId = insertId(rxResult);
      const rxInfo = parseJsonObject(input.rx);
      const fileName = str(rxInfo["fileName"], "").trim();
      if (fileName) {
        const safe = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
        await conn.execute(
          "INSERT INTO rx_documents (rx_case_id, object_key, original_name, mime_type, size_bytes, scan_status) VALUES (?, ?, ?, '', 0, 'pending')",
          [rxCaseId, `pending-upload/${rxCaseId}-${safe}`, fileName.slice(0, 255)],
        );
      }
    } else {
      await conn.execute("UPDATE orders SET rx_status = 'not_required' WHERE id = ?", [orderId]);
    }
    if (str(input.couponCode, "") !== "" && discountCents > 0) {
      await conn.execute("UPDATE coupons SET used_count = used_count + 1 WHERE code = ?", [
        str(input.couponCode, "").toUpperCase(),
      ]);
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

export async function updateOrder(
  idOrReference: string | number,
  patch: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  const row = await findOrderRow(idOrReference);
  if (!row) return null;
  const id = Number(row["id"]);
  const sets: string[] = [];
  const values: Param[] = [];
  const set = (column: string, value: Param) => {
    sets.push(`${column} = ?`);
    values.push(value);
  };

  if (hasOwn(patch, "status")) {
    if (!isOrderStatus(patch["status"])) fail("Invalid order status.", 400);
    const nextStatus = String(patch["status"]);
    const currentStatus = String(row["status"] ?? "");
    set("status", nextStatus);
    if (nextStatus === "cancelled" && currentStatus !== "cancelled") {
      sets.push("cancelled_at = NOW()");
      if (!hasOwn(patch, "fulfillmentStatus")) sets.push("fulfillment_status = 'cancelled'");
    } else if (nextStatus !== "cancelled" && currentStatus === "cancelled") {
      sets.push("cancelled_at = NULL");
      if (!hasOwn(patch, "fulfillmentStatus")) sets.push("fulfillment_status = 'unfulfilled'");
    }
  }
  if (hasOwn(patch, "fulfillmentStatus")) {
    const fs = str(patch["fulfillmentStatus"], "");
    if (!(FULFILLMENT_STATUSES as readonly string[]).includes(fs)) {
      fail("Invalid fulfillment status.", 400);
    }
    set("fulfillment_status", fs);
  }
  if (hasOwn(patch, "rxStatus")) {
    const rs = str(patch["rxStatus"], "");
    if (!(RX_STATUSES as readonly string[]).includes(rs)) {
      fail("Invalid prescription status.", 400);
    }
    set("rx_status", rs);
  }
  if (hasOwn(patch, "couponCode")) {
    set("coupon_code", str(patch["couponCode"], "").trim().toUpperCase());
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
    if (hasOwn(patch, key)) set(column, str(patch[key], ""));
  }
  for (const [key, column] of [
    ["shippingAddress", "shipping_address"],
    ["delivery", "delivery"],
    ["rx", "rx"],
  ] as const) {
    if (hasOwn(patch, key)) set(column, JSON.stringify(patch[key] ?? {}));
  }
  for (const [key, column] of [
    ["subtotalCents", "subtotal_cents"],
    ["discountCents", "discount_cents"],
    ["shippingCents", "shipping_cents"],
    ["taxCents", "tax_cents"],
    ["totalCents", "total_cents"],
  ] as const) {
    if (hasOwn(patch, key)) set(column, Math.trunc(num(patch[key], 0)));
  }

  if (sets.length > 0) {
    sets.push("updated_at = CURRENT_TIMESTAMP(3)");
    values.push(id);
    await getPool().execute(`UPDATE orders SET ${sets.join(", ")} WHERE id = ?`, values);
  }
  return getOrder(id);
}

export async function updateOrderStatus(
  idOrReference: string | number,
  status: string,
): Promise<Record<string, unknown> | null> {
  return updateOrder(idOrReference, { status });
}

export async function deleteOrder(idOrReference: string | number): Promise<boolean> {
  const row = await findOrderRow(idOrReference);
  if (!row) return false;
  const [result] = await getPool().execute("DELETE FROM orders WHERE id = ?", [Number(row["id"])]);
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

export function userFromRow(row: Row): UserRow {
  return {
    id: Number(row["id"] ?? 0),
    name: String(row["name"] ?? ""),
    email: String(row["email"] ?? ""),
    phone: String(row["phone"] ?? ""),
    role: String(row["role"] ?? "customer"),
    status: String(row["status"] ?? "active"),
    createdAt: String(row["created_at"] ?? ""),
  };
}

export async function listUsers(): Promise<UserRow[]> {
  // Staff accounts live in `admins`; `users` is the customer table only.
  const rows = await query("SELECT * FROM users WHERE role = 'customer' ORDER BY id DESC");
  return rows.map(userFromRow);
}

export function hashCustomerPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = createHash("sha256").update(`${salt}:${password}`).digest("hex");
  return `sha256:${salt}${hash}`;
}

export function verifyCustomerPassword(password: string, stored: string): boolean {
  if (stored.startsWith("sha256:") && stored.length === 7 + 32 + 64) {
    const salt = stored.slice(7, 39);
    const expected = stored.slice(39);
    const actual = createHash("sha256").update(`${salt}:${password}`).digest("hex");
    return expected.length === actual.length && timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
  }
  return false;
}

export async function createUser(input: Record<string, unknown>): Promise<UserRow> {
  const name = str(input["name"], "").trim();
  const email = str(input["email"], "").trim().toLowerCase();
  if (!name) fail("Name is required.", 400);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("A valid email is required.", 400);
  const phone = str(input["phone"], "");
  const status = str(input["status"], "active") || "active";
  const password = str(input["password"], "");
  const hash = password !== "" ? hashCustomerPassword(password) : null;
  let result: unknown;
  try {
    [result] = await getPool().execute(
      "INSERT INTO users (name, email, phone, role, status, password_hash, email_verified_at) VALUES (?, ?, ?, 'customer', ?, ?, NOW())",
      [name, email, phone, status, hash],
    );
  } catch (error) {
    translateDbError(error, "A user with that email already exists.");
  }
  const row = await queryOne("SELECT * FROM users WHERE id = ? LIMIT 1", [insertId(result)]);
  return userFromRow(row ?? {});
}

export async function updateUser(
  id: number,
  input: Record<string, unknown>,
): Promise<UserRow | null> {
  const row = await queryOne("SELECT * FROM users WHERE id = ? LIMIT 1", [id]);
  if (!row) return null;
  const existing = userFromRow(row);
  const email = hasOwn(input, "email") ? str(input["email"], "").trim().toLowerCase() : existing.email;
  const status = hasOwn(input, "status") ? str(input["status"], existing.status) : existing.status;
  const password = str(input["password"], "");
  const sets: string[] = [
    "name = ?",
    "email = ?",
    "phone = ?",
    "status = ?",
    "updated_at = CURRENT_TIMESTAMP(3)",
  ];
  const params: Param[] = [
    hasOwn(input, "name") ? str(input["name"], existing.name) : existing.name,
    email,
    hasOwn(input, "phone") ? str(input["phone"], existing.phone) : existing.phone,
    status,
  ];
  if (password !== "") {
    if (password.length < 6) fail("Password must be at least 6 characters.", 400);
    sets.push("password_hash = ?");
    params.push(hashCustomerPassword(password));
  }
  params.push(id);
  try {
    await getPool().execute(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`, params);
  } catch (error) {
    translateDbError(error, "A user with that email already exists.");
  }
  if (status !== "active") {
    await getPool().execute("DELETE FROM customer_sessions WHERE user_id = ?", [id]);
  }
  const updated = await queryOne("SELECT * FROM users WHERE id = ? LIMIT 1", [id]);
  return updated ? userFromRow(updated) : null;
}

export async function deleteUser(id: number): Promise<boolean> {
  const [result] = await getPool().execute("DELETE FROM users WHERE id = ?", [id]);
  return affected(result) > 0;
}



