export type AdminBatteryOption = {
  id: string;
  label: string;
  price: number;
  sku?: string;
  stockStatus?: string;
  isActive?: boolean;
};

export type AdminProduct = {
  slug: string;
  name: string;
  brand: string;
  type: "Portable" | "Home";
  price: number;
  listPrice?: number | null;
  salePrice?: number | null;
  saleStartsAt?: string | null;
  saleEndsAt?: string | null;
  image: string;
  gallery: string[];
  tagline: string;
  short: string;
  description?: string;
  weight: number;
  settings: string;
  maxSetting: number;
  battery: string;
  batteryHours: number;
  warranty: string;
  noise: string;
  faa: boolean;
  sku: string;
  gtin?: string;
  mpn?: string;
  delivery: string;
  dimensions: string;
  bestFor: string[];
  included: string[];
  batteryOptions: AdminBatteryOption[];
  status?: "published" | "draft" | "archived";
  position?: number;
  requiresRx?: boolean;
  inventoryBehavior?: string;
  stockStatus?: string;
  purchaseLimit?: number | null;
  supplierRef?: string;
  supplierCost?: number | null;
  seoTitle?: string;
  seoDescription?: string;
  canonicalPolicy?: string;
  indexStatus?: string;
  createdAt?: string;
  updatedAt?: string;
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
  requiresRx?: boolean;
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
  discountCents?: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  couponCode?: string;
  fulfillmentStatus?: string;
  rxStatus?: string;
  userId?: number | null;
  source?: string;
  cancelledAt?: string | null;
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
  unfulfilled: "Unfulfilled",
  processing: "Processing",
  returned: "Returned",
  failed: "Failed",
  completed: "Completed",
  approved: "Approved",
  rejected: "Rejected",
  needs_clarification: "Needs clarification",
  not_required: "Not required",
  expired: "Expired",
  revoked: "Revoked",
  refunded: "Refunded",
  partial_refund: "Partial refund",
  partially_paid: "Partially paid",
  paid: "Paid",
  unpaid: "Unpaid",
};

/** Colour bucket: green = successful/live, yellow = pending/draft, red = unsuccessful/hidden. */
export function statusTone(status: string): StatusTone {
  if (
    [
      "cancelled",
      "error",
      "archived",
      "disabled",
      "suspended",
      "lost",
      "hidden",
      "rejected",
      "revoked",
      "failed",
      "returned",
      "expired",
    ].includes(status)
  ) {
    return "red";
  }
  if (
    [
      "confirmed",
      "shipped",
      "delivered",
      "published",
      "active",
      "won",
      "qualified",
      "contacted",
      "approved",
      "completed",
      "paid",
      "clean",
    ].includes(status)
  ) {
    return "green";
  }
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

/* ------------------------- team / content types ------------------------- */

export type AdminAccount = {
  username: string;
  role: AdminRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
  failedLoginCount: number;
  lockedUntil: string | null;
};

export type AdminPost = {
  id: number;
  slug: string;
  title: string;
  category: string;
  excerpt: string;
  body: string;
  image: string;
  readMinutes: number;
  status: "draft" | "published" | "archived";
  publishedAt: string | null;
  seoTitle: string;
  seoDescription: string;
  updatedAt: string;
};

export type AdminFaq = {
  id: number;
  productSlug: string | null;
  question: string;
  answer: string;
  position: number;
  isPublished: boolean;
};

export type AdminReview = {
  id: number;
  productSlug: string | null;
  authorName: string;
  city: string;
  rating: number;
  title: string;
  body: string;
  status: "pending" | "published" | "hidden";
  isVerified: boolean;
  createdAt: string;
};

export type AdminBrand = {
  id: number;
  slug: string;
  name: string;
  line: string;
  about: string;
  founded: string;
  flagship: string;
  logo: string;
  position: number;
  isPublished: boolean;
};

export type AdminCoupon = {
  id: number;
  code: string;
  kind: "percent" | "fixed";
  value: number;
  minSubtotalCents: number;
  maxDiscountCents: number | null;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  usedCount: number;
  isActive: boolean;
};

export type AdminLead = {
  id: number;
  name: string;
  email: string;
  phone: string;
  contactPreference: string;
  topic: string;
  message: string;
  productSlug: string | null;
  pagePath: string;
  source: string;
  status: "new" | "contacted" | "qualified" | "follow_up" | "won" | "lost";
  assignee: string;
  nextFollowUpAt: string | null;
  linkedOrderReference: string;
  createdAt: string;
};

export type AdminSetting = {
  key: string;
  value: unknown;
  raw: string;
  updatedAt: string;
};

/* ------------------------- RBAC / audit / new modules ------------------------- */

export const ADMIN_ROLES = [
  "owner",
  "admin",
  "catalog",
  "support",
  "finance",
  "rx_reviewer",
  "fulfillment",
  "analytics",
] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

/**
 * Permission slugs enforced server-side in `public/api/index.php`
 * (`ROLE_PERMISSIONS`). Keep both lists in sync with docs/ADMIN_PERMISSIONS.md.
 */
export type AdminPermission =
  | "*"
  | "dashboard.view"
  | "orders.view"
  | "orders.edit"
  | "orders.delete"
  | "orders.export"
  | "catalog.view"
  | "catalog.edit"
  | "products.delete"
  | "accessories.view"
  | "accessories.edit"
  | "accessories.delete"
  | "brands.view"
  | "brands.edit"
  | "brands.delete"
  | "coupons.view"
  | "coupons.edit"
  | "coupons.delete"
  | "content.view"
  | "content.edit"
  | "content.delete"
  | "reviews.view"
  | "reviews.edit"
  | "reviews.delete"
  | "leads.view"
  | "leads.edit"
  | "leads.delete"
  | "customers.view"
  | "customers.edit"
  | "customers.delete"
  | "rx.view"
  | "rx.review"
  | "fulfillment.view"
  | "fulfillment.edit"
  | "fulfillment.delete"
  | "finance.view"
  | "finance.edit"
  | "settings.view"
  | "settings.edit"
  | "audit.view"
  | "team.view";

export function hasPermission(permissions: string[] | null | undefined, permission: AdminPermission): boolean {
  if (!permissions || permissions.length === 0) return false;
  return permissions.includes("*") || permissions.includes(permission);
}

export type RxDocument = {
  id: number;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: string;
  uploadedAt: string;
  hasFile?: boolean;
};

export type AdminRxCase = {
  id: number;
  orderId: number;
  orderItemId: number | null;
  orderReference: string;
  customerName: string;
  customerEmail: string;
  orderStatus: string;
  orderRxStatus: string;
  status: string;
  reviewer: string;
  decisionReason: string;
  submittedAt: string | null;
  decidedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  documents: RxDocument[];
};

export type AdminShipment = {
  id: number;
  orderId: number;
  orderReference: string;
  carrier: string;
  trackingNumber: string;
  supplierRef: string;
  status: string;
  shippedAt: string | null;
  deliveredAt: string | null;
  createdBy: string;
  createdAt: string;
};

export type AdminRefund = {
  id: number;
  orderId: number;
  orderReference: string;
  customerEmail: string;
  amountCents: number;
  reason: string;
  providerRefundId: string;
  status: string;
  createdBy: string;
  createdAt: string;
  completedAt: string | null;
};

export type AdminAuditEntry = {
  id: number;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  before: unknown;
  after: unknown;
  ip: string;
  createdAt: string;
};

export type AdminDashboardMetrics = {
  orders: {
    total: number;
    confirmed: number;
    pending: number;
    cancelled: number;
    error: number;
    shipped: number;
    delivered: number;
    revenueCents: number;
  } | null;
  byStatus: Record<string, number>;
  byFulfillment: Record<string, number>;
  byRxStatus: Record<string, number>;
  byPaymentStatus: Record<string, number>;
  daily: { date: string; orders: number; revenueCents: number }[];
  counts: {
    rxPending?: number;
    refundsPending?: number;
    publishedProducts?: number;
    products?: number;
    leads?: number;
    newLeads?: number;
    users?: number;
    publishedPosts?: number;
    pendingReviews?: number;
    [key: string]: number | undefined;
  };
};
