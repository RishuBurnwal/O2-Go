/**
 * Server-only booking helper: write a validated checkout order into the store database.
 *
 * Payment status drives the order status automatically:
 *  - bank transfer / awaiting payment -> `pending`
 *  - card / PayPal completed        -> `confirmed`
 *  - payment failure / validation   -> `error`
 */
import { createOrder, updateOrder, type NewOrderInput } from "./db.server";
import type { BuiltOrder } from "./checkout";

export type OrderRecordOptions = {
  paymentMethod: string;
  paymentStatus: "pending" | "paid" | "failed";
  paymentOrderId?: string;
  paymentCaptureId?: string;
  notes?: string;
};

export function statusForPayment(
  paymentMethod: string,
  paymentStatus: OrderRecordOptions["paymentStatus"],
): "pending" | "confirmed" | "error" {
  if (paymentStatus === "failed") return "error";
  if (paymentStatus === "paid") return paymentMethod === "bank-transfer" ? "pending" : "confirmed";
  return "pending";
}

/**
 * Persist an already-validated order. Safe to call again for the same
 * reference: `createOrder` returns the existing row and `updateOrder` applies
 * the latest payment metadata.
 */
export async function recordOrder(
  order: BuiltOrder,
  options: OrderRecordOptions,
): Promise<Record<string, unknown>> {
  const status = statusForPayment(options.paymentMethod, options.paymentStatus);
  const input: NewOrderInput = {
    reference: order.reference,
    status,
    paymentMethod: options.paymentMethod,
    paymentStatus: options.paymentStatus,
    customerName: order.shipping.fullName,
    customerEmail: order.contact.email,
    customerPhone: order.contact.phone ?? "",
    shippingAddress: order.shipping,
    delivery: order.delivery,
    rx: order.rx,
    subtotalCents: order.totals.subtotalCents,
    shippingCents: order.totals.shippingCents,
    taxCents: order.totals.taxCents,
    totalCents: order.totals.totalCents,
    notes: options.notes ?? "",
    items: order.lines.map((line) => ({
      kind: line.kind,
      ref: line.kind === "product" ? (line.slug ?? "") : (line.accessoryId ?? ""),
      name: line.name,
      qty: line.qty,
      unitPriceCents: line.unitPriceCents,
      lineTotalCents: line.lineTotalCents,
      meta: line.batteryOptionId ? { batteryOptionId: line.batteryOptionId } : {},
    })),
  };
  if (options.paymentOrderId) input.paymentOrderId = options.paymentOrderId;
  if (options.paymentCaptureId) input.paymentCaptureId = options.paymentCaptureId;

  const created = await createOrder(input);
  const patch: Record<string, unknown> = { status };
  if (options.paymentOrderId) patch["paymentOrderId"] = options.paymentOrderId;
  if (options.paymentCaptureId) patch["paymentCaptureId"] = options.paymentCaptureId;
  return (await updateOrder(Number(created["id"]), patch)) ?? created;
}
