export type AdminBatteryOption = { id: string; label: string; price: number };

export type AdminProduct = {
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
  batteryOptions: AdminBatteryOption[];
};

export type AdminAccessory = {
  id: string;
  name: string;
  price: number;
  image: string;
  note: string;
  fits: string[];
};

export type AdminUser = {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  createdAt: string;
};

export type AdminOrderItem = {
  id: number;
  kind: string;
  ref: string;
  name: string;
  qty: number;
  unitPriceCents: number;
  lineTotalCents: number;
  meta: Record<string, unknown>;
};

export type AdminOrder = {
  id: number;
  reference: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  paymentOrderId: string;
  paymentCaptureId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: {
    fullName?: string;
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    zip?: string;
    country?: string;
  };
  delivery: Record<string, unknown>;
  rx: Record<string, unknown>;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
  items: AdminOrderItem[];
};

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "cancelled",
  "error",
  "shipped",
  "delivered",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type StatusTone = "green" | "yellow" | "red";

export const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  error: "Error",
  shipped: "Shipped",
  delivered: "Delivered",
};

/** Colour bucket: green = successful, yellow = pending/other, red = unsuccessful. */
export function statusTone(status: string): StatusTone {
  if (status === "cancelled" || status === "error") return "red";
  if (status === "confirmed" || status === "shipped" || status === "delivered") return "green";
  return "yellow";
}

export const TONE_CLASS: Record<StatusTone, string> = {
  green: "border-success/40 bg-mint text-success",
  yellow: "border-amber-400/60 bg-amber-50 text-amber-800",
  red: "border-red-400/60 bg-red-50 text-red-700",
};

export const TONE_DOT: Record<StatusTone, string> = {
  green: "bg-success",
  yellow: "bg-amber-500",
  red: "bg-red-500",
};

export const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
