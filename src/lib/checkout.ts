/**
 * Shared checkout contract.
 *
 * This module is imported by BOTH the client (CheckoutForm) and the server
 * (PayPal route handlers). It must therefore stay free of any server-only or
 * secret-reading logic — the demo/secret helpers live in `checkout.server.ts`.
 *
 * The client is expected to `import type { ... }` from here so the validation
 * and pricing code is tree-shaken / never bundled into the browser build.
 *
 * Server is the single source of price truth: the client only ever sends item
 * identity (kind + slug/accessoryId + optional batteryOptionId) and a quantity.
 * Any `price`/`total`/`amount` sent by the client is ignored.
 */
import { accessoryById, productBySlug } from "./catalog";

export const MAX_QTY = 9;
export const EXPEDITED_SHIPPING_CENTS = 4900;

export type CheckoutLineInput = {
  kind: "product" | "accessory";
  slug?: string;
  accessoryId?: string;
  batteryOptionId?: string;
  qty: number;
};

export type CheckoutContact = { email: string; phone?: string };

export type CheckoutShipping = {
  fullName: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  zip: string;
  country: string;
};

export type CheckoutDelivery = {
  method: "standard" | "expedited";
  targetDate?: string;
  locationType: string;
  giftMessage?: string;
};

export type CheckoutRx = {
  acknowledged: boolean;
  sendLater: boolean;
  fileName?: string;
  objectKey?: string;
  mimeType?: string;
  sizeBytes?: number;
  checksum?: string;
};

export type CheckoutPayload = {
  sessionId: string;
  /** Client-generated order reference shown on the confirmation screen. */
  reference?: string;
  /** Shopper's chosen payment method id (e.g. "bank-transfer", "card-credit"). */
  paymentMethod?: string;
  /** Applied coupon code, validated and priced again on the server. */
  coupon?: string | null;
  lines: CheckoutLineInput[];
  contact: CheckoutContact;
  shipping: CheckoutShipping;
  delivery: CheckoutDelivery;
  rx: CheckoutRx;
};

export type ServerLine = {
  kind: "product" | "accessory";
  slug?: string;
  accessoryId?: string;
  batteryOptionId?: string;
  name: string;
  qty: number;
  unitPriceCents: number;
  lineTotalCents: number;
};

export type OrderTotals = {
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
};

export type BuiltOrder = {
  sessionId: string;
  reference: string;
  lines: ServerLine[];
  totals: OrderTotals;
  contact: { email: string; phone?: string };
  shipping: CheckoutShipping;
  delivery: CheckoutDelivery;
  rx: CheckoutRx;
  /** True when the shopper will send the prescription after checkout. */
  rxRequired: boolean;
};

export type BuildError = {
  ok: false;
  error: "Validation";
  message: string;
  fields: Record<string, string>;
};

export type BuildResult = { ok: true; order: BuiltOrder } | BuildError;

/** Exact integer cent conversion — catalog prices are whole dollars. */
export const toCents = (dollars: number): number => Math.round(dollars * 100);

const REF_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A human-friendly order reference, used as the PayPal `custom_id`. */
export function newReference(): string {
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += REF_CHARS.charAt(Math.floor(Math.random() * REF_CHARS.length));
  }
  return `O2G-${new Date().getFullYear()}-${suffix}`;
}

/* ----------------------------- raw accessors ----------------------------- */

type Raw = Record<string, unknown>;

const obj = (value: unknown): Raw =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};

const str = (value: unknown): string =>
  typeof value === "string" ? value : typeof value === "number" ? String(value) : "";

const bool = (value: unknown): boolean => value === true || value === "true";

/**
 * Validate every field and re-price every line from the catalog. Returns either
 * a fully priced order or a structured 400-style validation error. Never reads
 * a price/amount from the input.
 */
export function buildOrder(raw: unknown): BuildResult {
  const input = obj(raw);
  const sessionId = str(input["sessionId"]).trim();

  const rawLines = Array.isArray(input["lines"]) ? (input["lines"] as unknown[]) : [];
  if (rawLines.length === 0) {
    return {
      ok: false,
      error: "Validation",
      message: "Your cart is empty.",
      fields: { lines: "Add at least one item to your cart." },
    };
  }

  const lines: ServerLine[] = [];
  for (const item of rawLines) {
    const line = obj(item);
    const kind = str(line["kind"]);
    const qtyNumber = Number(line["qty"]);
    if (!Number.isFinite(qtyNumber) || Math.floor(qtyNumber) < 1) {
      return {
        ok: false,
        error: "Validation",
        message: "Each item needs a quantity of at least 1.",
        fields: { lines: "Quantity must be at least 1." },
      };
    }
    const qty = Math.min(Math.floor(qtyNumber), MAX_QTY);

    if (kind === "product") {
      const slug = str(line["slug"]).trim();
      const product = productBySlug(slug);
      if (!product) {
        return {
          ok: false,
          error: "Validation",
          message: `We could not find the product "${slug || "(missing)"}".`,
          fields: { lines: "Unknown product." },
        };
      }
      // Battery upgrade is part of the line identity: resolve its own price.
      let unitPrice = product.price;
      let batteryOptionId: string | undefined;
      const batteryId = str(line["batteryOptionId"]).trim();
      if (batteryId) {
        const option = product.batteryOptions.find((candidate) => candidate.id === batteryId);
        if (!option) {
          return {
            ok: false,
            error: "Validation",
            message: `That battery option is not available for the ${product.name}.`,
            fields: { lines: "Unknown battery option." },
          };
        }
        unitPrice = option.price;
        batteryOptionId = option.id;
      }
      const unitPriceCents = toCents(unitPrice);
      const priced: ServerLine = {
        kind: "product",
        slug: product.slug,
        name: product.name,
        qty,
        unitPriceCents,
        lineTotalCents: unitPriceCents * qty,
      };
      if (batteryOptionId !== undefined) priced.batteryOptionId = batteryOptionId;
      lines.push(priced);
      continue;
    }

    if (kind === "accessory") {
      const id = str(line["accessoryId"]).trim();
      const accessory = accessoryById(id);
      if (!accessory) {
        return {
          ok: false,
          error: "Validation",
          message: `We could not find the accessory "${id || "(missing)"}".`,
          fields: { lines: "Unknown accessory." },
        };
      }
      const unitPriceCents = toCents(accessory.price);
      lines.push({
        kind: "accessory",
        accessoryId: accessory.id,
        name: accessory.name,
        qty,
        unitPriceCents,
        lineTotalCents: unitPriceCents * qty,
      });
      continue;
    }

    return {
      ok: false,
      error: "Validation",
      message: "Your cart contains an unknown item type.",
      fields: { lines: "Unknown item type." },
    };
  }

  /* ------------------------------- contact ------------------------------- */
  const fields: Record<string, string> = {};
  const contactRaw = obj(input["contact"]);
  const email = str(contactRaw["email"]).trim();
  const phone = str(contactRaw["phone"]).trim();
  if (!email) fields["contact.email"] = "Please enter your email address.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))
    fields["contact.email"] = "That email address does not look right.";
  if (phone) {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) fields["contact.phone"] = "Enter a valid phone number.";
  }

  /* ------------------------------- shipping ------------------------------ */
  const shipRaw = obj(input["shipping"]);
  const fullName = str(shipRaw["fullName"]).trim();
  const line1 = str(shipRaw["line1"]).trim();
  const line2 = str(shipRaw["line2"]).trim();
  const city = str(shipRaw["city"]).trim();
  const state = str(shipRaw["state"]).trim();
  const zip = str(shipRaw["zip"]).trim();
  const country = str(shipRaw["country"]).trim() || "US";
  if (fullName.length < 2) fields["shipping.fullName"] = "Enter the full name.";
  if (!line1) fields["shipping.line1"] = "Enter the street address.";
  if (!city) fields["shipping.city"] = "Enter the city.";
  if (!/^[A-Za-z]{2}$/.test(state)) fields["shipping.state"] = "Use the 2-letter state code.";
  if (!/^\d{5}(-\d{4})?$/.test(zip)) fields["shipping.zip"] = "Enter a valid ZIP code.";
  if (!country) fields["shipping.country"] = "Enter a country.";

  /* ------------------------------- delivery ------------------------------ */
  const deliveryRaw = obj(input["delivery"]);
  const methodValue = str(deliveryRaw["method"]);
  const isExpedited = methodValue === "expedited";
  if (methodValue !== "standard" && methodValue !== "expedited")
    fields["delivery.method"] = "Choose a delivery method.";
  const targetDate = str(deliveryRaw["targetDate"]).trim();
  const locationType = str(deliveryRaw["locationType"]).trim() || "House";
  const giftMessage = str(deliveryRaw["giftMessage"]).trim();

  /* ---------------------------------- rx --------------------------------- */
  const rxRaw = obj(input["rx"]);
  const acknowledged = bool(rxRaw["acknowledged"]);
  const sendLater = bool(rxRaw["sendLater"]);
  const fileName = str(rxRaw["fileName"]).trim();
  if (!acknowledged) fields["rx.acknowledged"] = "Please acknowledge the prescription requirement.";
  if (!sendLater && !fileName) fields["rx.file"] = "Upload your prescription or choose to send it later.";

  const errorKeys = Object.keys(fields);
  if (errorKeys.length > 0) {
    const firstKey = errorKeys[0] ?? "";
    return {
      ok: false,
      error: "Validation",
      message: fields[firstKey] ?? "Please fix the highlighted fields.",
      fields,
    };
  }

  /* -------------------------------- totals ------------------------------- */
  const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
  const shippingCents = isExpedited ? EXPEDITED_SHIPPING_CENTS : 0;
  const taxCents = 0;
  const totals: OrderTotals = {
    subtotalCents,
    shippingCents,
    taxCents,
    totalCents: subtotalCents + shippingCents + taxCents,
  };

  const contact: { email: string; phone?: string } = { email };
  if (phone) contact.phone = phone;

  const shipping: CheckoutShipping = { fullName, line1, city, state, zip, country };
  if (line2) shipping.line2 = line2;

  const delivery: CheckoutDelivery = {
    method: isExpedited ? "expedited" : "standard",
    locationType,
  };
  if (targetDate) delivery.targetDate = targetDate;
  if (giftMessage) delivery.giftMessage = giftMessage;

  const rx: CheckoutRx = { acknowledged, sendLater };
  if (fileName) rx.fileName = fileName;

  const suppliedReference = str(input["reference"]).trim();
  const reference = /^O2G-\d{4}-[A-Z0-9]{6}$/.test(suppliedReference)
    ? suppliedReference
    : newReference();

  return {
    ok: true,
    order: {
      sessionId,
      reference,
      lines,
      totals,
      contact,
      shipping,
      delivery,
      rx,
      rxRequired: !fileName,
    },
  };
}
