import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CircleCheck,
  CreditCard,
  HelpCircle,
  Landmark,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Minus,
  PackageCheck,
  Phone,
  Plus,
  ShieldCheck,
  Smartphone,
  Tag,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { money, store, useCatalogVersion } from "@/lib/catalog";
import { newReference, type CheckoutLineInput, type CheckoutPayload } from "@/lib/checkout";
import { US_STATES, isUSStateAbbr, stateLabel } from "@/lib/us-states";
import { useCart, type LocationType } from "./cart";
import { DateField } from "./DateField";
import { BankAccountDetails, BankTransferPanel } from "./BankTransferPanel";
import { cn } from "@/lib/utils";

const LOCATION_TYPES: LocationType[] = ["House", "Apartment", "Business", "Hospital"];
const EXPEDITED_SHIPPING = 49;

type DeliveryMethod = "standard" | "expedited";

type PayMethod =
  "card-credit" | "card-debit" | "google-pay" | "apple-pay" | "paypal" | "bank-transfer";

const PAY_METHODS: { id: PayMethod; label: string; icon: typeof CreditCard }[] = [
  { id: "card-credit", label: "Credit Card", icon: CreditCard },
  { id: "card-debit", label: "Debit Card", icon: CreditCard },
  { id: "google-pay", label: "Google Pay", icon: Smartphone },
  { id: "apple-pay", label: "Apple Pay", icon: Smartphone },
  { id: "paypal", label: "PayPal", icon: Wallet },
  { id: "bank-transfer", label: "Bank Transfer", icon: Landmark },
];

/** Fallback coupon table — percentage off the subtotal when config is unavailable. */
const COUPONS: Record<string, number> = { O2GO10: 0.1, WELCOME15: 0.15, SAVE20: 0.2 };

type ServerCoupon = {
  code: string;
  kind: "percent" | "fixed";
  value: number;
  minSubtotalCents: number;
  maxDiscountCents: number | null;
};

type Fields = {
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  method: DeliveryMethod;
  targetDate: string;
  locationType: LocationType;
  giftMessage: string;
  acknowledged: boolean;
  sendLater: boolean;
  fileName: string;
};

type ErrorKey =
  | "email"
  | "phone"
  | "firstName"
  | "lastName"
  | "line1"
  | "city"
  | "state"
  | "zip"
  | "acknowledged"
  | "rxFile";

type Errors = Partial<Record<ErrorKey, string>>;

type OrderLine = {
  key: string;
  name: string;
  meta?: string;
  image: string;
  qty: number;
  price: number;
};

type OrderDetails = {
  orderId: string;
  paymentLabel: string;
  bankTransfer: boolean;
  deliveryMethod: DeliveryMethod;
  targetDate: string;
  locationType: LocationType;
  customerName: string;
  email: string;
  phone: string;
  address: { line1: string; line2: string; city: string; state: string; zip: string };
  lines: OrderLine[];
  subtotal: number;
  discount: number;
  coupon: string | null;
  shippingFee: number;
  total: number;
  giftMessage: string;
  rxFileName: string;
};

const ERROR_FIELD_ID: Record<ErrorKey, string> = {
  email: "co-email",
  phone: "co-phone",
  firstName: "co-firstname",
  lastName: "co-lastname",
  line1: "co-line1",
  city: "co-city",
  state: "co-state",
  zip: "co-zip",
  acknowledged: "co-acknowledge",
  rxFile: "co-file",
};

function validate(fields: Fields): Errors {
  const errors: Errors = {};
  const email = fields.email.trim();
  if (!email) errors.email = "Please enter your email address.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))
    errors.email = "That email address does not look right — please check it.";

  const phone = fields.phone.replace(/\D/g, "");
  if (phone && (phone.length < 10 || phone.length > 15))
    errors.phone = "Enter a 10–15 digit phone number.";

  if (fields.firstName.trim().length < 2) errors.firstName = "Please enter your first name.";
  if (fields.lastName.trim().length < 2) errors.lastName = "Please enter your last name.";
  if (!fields.line1.trim()) errors.line1 = "Please enter your street address.";
  if (!fields.city.trim()) errors.city = "Please enter your city.";
  if (!isUSStateAbbr(fields.state.trim())) errors.state = "Please choose your state from the list.";
  if (!/^\d{5}$/.test(fields.zip.trim()))
    errors.zip = "Enter a 5-digit ZIP code (for example 91203).";

  if (!fields.acknowledged)
    errors.acknowledged = "Please acknowledge the prescription requirement.";
  if (!fields.sendLater && !fields.fileName)
    errors.rxFile = "Upload your prescription or choose to send it later.";

  return errors;
}

const formatDate = (iso: string) => {
  if (!iso) return "—";
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const newSessionId = () => {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
      return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

function loadPaypalSdk(clientId: string): Promise<PayPalSdk | null> {
  return new Promise((resolve) => {
    const w = window as unknown as { paypal?: PayPalSdk };
    if (w.paypal) {
      resolve(w.paypal);
      return;
    }
    const existing = document.getElementById("paypal-sdk") as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => resolve(w.paypal ?? null));
      existing.addEventListener("error", () => resolve(null));
      return;
    }
    const script = document.createElement("script");
    script.id = "paypal-sdk";
    script.async = true;
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(
      clientId,
    )}&currency=USD&intent=capture&components=buttons`;
    script.onload = () => resolve(w.paypal ?? null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
}

type PayPalButtonsConfig = {
  style?: Record<string, unknown>;
  createOrder: () => Promise<string>;
  onApprove: (data: { orderID: string }) => Promise<void>;
  onError: () => void;
};
type PayPalSdk = {
  Buttons: (config: PayPalButtonsConfig) => { render: (el: HTMLElement) => void };
};

export function CheckoutForm() {
  useCatalogVersion();
  const {
    lines,
    total,
    clear,
    removeLine,
    setQty,
    zip: cartZip,
    deliveryDate,
    locationType: cartLocation,
    giftMessage: cartGift,
  } = useCart();

  const [fields, setFields] = useState<Fields>(() => ({
    email: "",
    phone: "",
    firstName: "",
    lastName: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    // Only prefill a ZIP the validator accepts.
    zip: /^\d{5}$/.test(cartZip) ? cartZip : "",
    country: "US",
    method: "standard",
    targetDate: deliveryDate || "",
    locationType: cartLocation,
    giftMessage: cartGift || "",
    acknowledged: false,
    sendLater: false,
    fileName: "",
  }));
  const [errors, setErrors] = useState<Errors>({});
  const [summaryVisible, setSummaryVisible] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [serverError, setServerError] = useState("");
  const [order, setOrder] = useState<OrderDetails | null>(null);
  const [payMethod, setPayMethod] = useState<PayMethod>("card-credit");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState("");
  // Payment config is owned by the server (see /api/checkout/config).
  const [config, setConfig] = useState<{
    demo: boolean;
    clientId: string | null;
    coupons?: ServerCoupon[];
    shipping?: {
      freeThresholdCents?: number;
      flatRateCents?: number;
      expeditedCents?: number;
      label?: string;
    };
    bank?: { enabled?: boolean } & Record<string, unknown>;
  } | null>(null);
  const [configFailed, setConfigFailed] = useState(false);
  const [configAttempt, setConfigAttempt] = useState(0);

  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const paypalContainerRef = useRef<HTMLDivElement>(null);
  const clearedRef = useRef(false);
  const sessionIdRef = useRef("");
  if (!sessionIdRef.current) sessionIdRef.current = newSessionId();
  const orderRef = useRef("");
  if (!orderRef.current) orderRef.current = newReference();
  // Metadata for a successfully uploaded prescription file (object storage).
  const rxUploadRef = useRef<{
    key: string;
    mimeType: string;
    sizeBytes: number;
    checksum: string;
  } | null>(null);

  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;

  // Read inside the PayPal SDK callbacks so the confirmation always records the
  // method the shopper last chose.
  const payMethodRef = useRef(payMethod);
  payMethodRef.current = payMethod;

  const paypalClientId = config && !config.demo ? (config.clientId ?? "") : "";
  const configLoading = config === null && !configFailed;
  const onlineSelected = payMethod !== "bank-transfer";
  // Bank transfer is only offered when the admin-enabled `store.bank.enabled` flag is on.
  const bankEnabled = config ? config.bank?.enabled !== false : true;
  const onlineAvailable = Boolean(paypalClientId);
  const submitting = status === "submitting";

  /* ------------------------------ pricing -------------------------------- */
  const subtotal = total;
  const activeCoupons: ServerCoupon[] =
    config?.coupons && config.coupons.length > 0
      ? config.coupons
      : Object.entries(COUPONS).map(([code, rate]) => ({
          code,
          kind: "percent" as const,
          value: Math.round(rate * 100),
          minSubtotalCents: 0,
          maxDiscountCents: null,
        }));
  const couponRule = appliedCoupon
    ? activeCoupons.find((c) => c.code === appliedCoupon)
    : undefined;
  const discountCents =
    couponRule && Math.round(subtotal * 100) >= couponRule.minSubtotalCents
      ? Math.min(
          couponRule.kind === "percent"
            ? Math.round(Math.round(subtotal * 100) * (couponRule.value / 100))
            : Math.round(couponRule.value * 100),
          couponRule.maxDiscountCents ?? Number.MAX_SAFE_INTEGER,
          Math.round(subtotal * 100),
        )
      : 0;
  const discount = Math.round(discountCents / 100);
  // Shipping rates come from the admin-editable `checkout.shipping` setting.
  const shipCfg = config?.shipping ?? {};
  const subtotalCents = Math.round(subtotal * 100);
  const standardShippingCents =
    subtotalCents >= (shipCfg.freeThresholdCents ?? 0) ? 0 : (shipCfg.flatRateCents ?? 0);
  const expeditedShippingCents = shipCfg.expeditedCents ?? EXPEDITED_SHIPPING * 100;
  const shippingCents =
    fields.method === "expedited" ? expeditedShippingCents : standardShippingCents;
  const shippingFee = Math.round(shippingCents / 100);
  const grandTotal = Math.max(0, subtotal - discount + shippingFee);

  // If the server disables bank transfer, fall back to the default card method.
  useEffect(() => {
    if (!bankEnabled && payMethodRef.current === "bank-transfer") {
      setPayMethod("card-credit");
    }
  }, [bankEnabled]);

  // Fetch the authoritative demo/real state from the server on mount.
  useEffect(() => {
    let cancelled = false;
    setConfigFailed(false);
    fetch("/api/checkout/config")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("config"))))
      .then((data: unknown) => {
        if (cancelled) return;
        const value = data as {
          demo?: unknown;
          clientId?: unknown;
          coupons?: ServerCoupon[];
        };
        setConfig({
          demo: value.demo === true,
          clientId: typeof value.clientId === "string" && value.clientId ? value.clientId : null,
          ...(Array.isArray(value.coupons)
            ? {
                coupons: value.coupons.filter(
                  (c): c is ServerCoupon =>
                    Boolean(c) &&
                    typeof c.code === "string" &&
                    (c.kind === "percent" || c.kind === "fixed") &&
                    Number.isFinite(c.value),
                ),
              }
            : {}),
        });
      })
      .catch(() => {
        if (!cancelled) setConfigFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [configAttempt]);

  const update = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    setFields((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key as ErrorKey];
      return next;
    });
  };

  const buildPayloadLines = (): CheckoutLineInput[] =>
    lines.map((line) =>
      line.kind === "product"
        ? {
            kind: "product",
            slug: line.slug ?? "",
            ...(line.batteryOptionId ? { batteryOptionId: line.batteryOptionId } : {}),
            qty: line.qty,
          }
        : { kind: "accessory", accessoryId: line.accessoryId ?? "", qty: line.qty },
    );

  const buildPayload = (source: Fields): CheckoutPayload => ({
    sessionId: sessionIdRef.current,
    reference: orderRef.current,
    paymentMethod: payMethodRef.current,
    ...(appliedCoupon ? { coupon: appliedCoupon } : {}),
    lines: buildPayloadLines(),
    contact: {
      email: source.email.trim(),
      ...(source.phone.trim() ? { phone: source.phone.trim() } : {}),
    },
    shipping: {
      fullName: `${source.firstName.trim()} ${source.lastName.trim()}`.trim(),
      line1: source.line1.trim(),
      ...(source.line2.trim() ? { line2: source.line2.trim() } : {}),
      city: source.city.trim(),
      state: source.state.trim().toUpperCase(),
      zip: source.zip.trim(),
      country: source.country.trim() || "US",
    },
    delivery: {
      method: source.method,
      ...(source.targetDate ? { targetDate: source.targetDate } : {}),
      locationType: source.locationType,
      ...(source.giftMessage.trim() ? { giftMessage: source.giftMessage.trim() } : {}),
    },
    rx: {
      acknowledged: source.acknowledged,
      sendLater: source.sendLater,
      ...(source.fileName ? { fileName: source.fileName } : {}),
      ...(rxUploadRef.current
        ? {
            objectKey: rxUploadRef.current.key,
            mimeType: rxUploadRef.current.mimeType,
            sizeBytes: rxUploadRef.current.sizeBytes,
            checksum: rxUploadRef.current.checksum,
          }
        : {}),
    },
  });

  const payLabel = (method: PayMethod) => PAY_METHODS.find((m) => m.id === method)?.label ?? "Card";

  /**
   * Snapshot the order before the cart is emptied. Every value shown on the
   * confirmation screen comes from here, so clearing the cart cannot blank it out.
   */
  const buildOrder = (
    orderId: string,
    paymentLabel: string,
    bankTransfer: boolean,
  ): OrderDetails => {
    const source = fieldsRef.current;
    return {
      orderId,
      paymentLabel,
      bankTransfer,
      deliveryMethod: source.method,
      targetDate: source.targetDate,
      locationType: source.locationType,
      customerName: `${source.firstName.trim()} ${source.lastName.trim()}`.trim(),
      email: source.email.trim(),
      phone: source.phone.trim(),
      address: {
        line1: source.line1.trim(),
        line2: source.line2.trim(),
        city: source.city.trim(),
        state: source.state.trim().toUpperCase(),
        zip: source.zip.trim(),
      },
      lines: lines.map((line) => ({
        key: line.key,
        name: line.name,
        image: line.image,
        qty: line.qty,
        price: line.price,
        ...(line.meta ? { meta: line.meta } : {}),
      })),
      subtotal,
      discount,
      coupon: appliedCoupon,
      shippingFee,
      total: grandTotal,
      giftMessage: source.giftMessage.trim(),
      rxFileName: source.fileName,
    };
  };

  const completeSuccess = (orderId: string, paymentLabel: string, bankTransfer: boolean) => {
    const details = buildOrder(orderId, paymentLabel, bankTransfer);
    if (!clearedRef.current) {
      clearedRef.current = true;
      clear();
    }
    setOrder(details);
    setStatus("success");
  };

  const runCreate = async (payload: CheckoutPayload): Promise<string> => {
    const res = await fetch("/api/checkout/paypal/create", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      orderId?: string;
      amount?: { value?: string };
      message?: string;
    };
    if (!res.ok || !data.orderId) throw new Error(data.message ?? "Could not start the payment.");
    return data.orderId;
  };

  const runCapture = async (
    orderId: string,
    payload: CheckoutPayload,
  ): Promise<{ reference: string; amount: string }> => {
    const res = await fetch("/api/checkout/paypal/capture", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: sessionIdRef.current, orderId, payload }),
    });
    const data = (await res.json()) as {
      status?: string;
      reference?: string;
      amount?: { value?: string };
      message?: string;
    };
    if (!res.ok || data.status !== "COMPLETED")
      throw new Error(data.message ?? "We could not complete the payment.");
    return {
      reference: data.reference || orderRef.current,
      amount: data.amount?.value ?? "",
    };
  };

  const runBankTransfer = async (payload: CheckoutPayload): Promise<void> => {
    const res = await fetch("/api/checkout/bank-transfer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { reference?: string; message?: string };
    if (!res.ok || !data.reference)
      throw new Error(data.message ?? "Could not place the order.");
  };

  const startBankTransfer = async () => {
    setStatus("submitting");
    setServerError("");
    setSummaryVisible(false);
    try {
      await runBankTransfer(buildPayload(fieldsRef.current));
      completeSuccess(orderRef.current, "Bank Transfer", true);
    } catch (error) {
      setStatus("error");
      setServerError(
        error instanceof Error ? error.message : "Something went wrong. Please retry.",
      );
    }
  };

  const startPayment = async () => {
    setStatus("submitting");
    setServerError("");
    setSummaryVisible(false);
    try {
      const payload = buildPayload(fieldsRef.current);
      const orderId = await runCreate(payload);
      const captured = await runCapture(orderId, payload);
      completeSuccess(captured.reference, payLabel(payMethodRef.current), false);
    } catch (error) {
      setStatus("error");
      setServerError(
        error instanceof Error ? error.message : "Something went wrong. Please retry.",
      );
    }
  };

  const focusFirstError = (next: Errors) => {
    setErrors(next);
    setSummaryVisible(true);
    const first = (Object.keys(next) as ErrorKey[])[0];
    window.requestAnimationFrame(() => {
      if (!first) return;
      document.getElementById(ERROR_FIELD_ID[first])?.focus();
    });
  };

  /** Validate the whole form; returns true when it is safe to submit. */
  const validateAll = (): boolean => {
    const next = validate(fieldsRef.current);
    if (Object.keys(next).length > 0) {
      focusFirstError(next);
      return false;
    }
    setErrors({});
    return true;
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // With Bank Transfer selected, the details are collected in the bank panel and it
    // submits itself. Letting the outer form through here would start a card payment
    // for a shopper who never chose a card.
    if (payMethodRef.current === "bank-transfer") return;
    if (!validateAll()) return;
    void startPayment();
  };

  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError("Enter a coupon code.");
      return;
    }
    const rule = activeCoupons.find((c) => c.code === code);
    if (!rule) {
      setAppliedCoupon(null);
      setCouponError("That coupon code is not valid.");
      return;
    }
    if (Math.round(subtotal * 100) < rule.minSubtotalCents) {
      setAppliedCoupon(null);
      setCouponError(
        `Spend at least ${money(rule.minSubtotalCents / 100)} to use ${code}.`,
      );
      return;
    }
    setAppliedCoupon(code);
    setCouponError("");
    toast.success(`Coupon ${code} applied`);
  };

  // Real PayPal Buttons (only when a public client id is configured).
  useEffect(() => {
    if (!onlineSelected || !paypalClientId) return;
    let cancelled = false;
    void loadPaypalSdk(paypalClientId).then((paypal) => {
      if (cancelled || !paypal || !paypalContainerRef.current) return;
      const el = paypalContainerRef.current;
      el.innerHTML = "";
      paypal
        .Buttons({
          style: { layout: "vertical", shape: "pill", color: "gold", label: "paypal" },
          createOrder: async () => runCreate(buildPayload(fieldsRef.current)),
          onApprove: async (data) => {
            setStatus("submitting");
            setServerError("");
            try {
              const captured = await runCapture(data.orderID, buildPayload(fieldsRef.current));
              completeSuccess(captured.reference, payLabel(payMethodRef.current), false);
            } catch (error) {
              setStatus("error");
              setServerError(
                error instanceof Error ? error.message : "We could not complete the payment.",
              );
            }
          },
          onError: () => {
            setStatus("error");
            setServerError("PayPal could not complete the payment. Please try again.");
          },
        })
        .render(el);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlineSelected, paypalClientId]);

  // Move focus to the confirmation heading on success.
  useEffect(() => {
    if (status === "success") headingRef.current?.focus();
  }, [status]);

  /* --------------------------- empty-cart guard --------------------------- */
  if (!order && lines.length === 0) {
    return (
      <div className="card-soft mx-auto mt-8 max-w-xl p-8 text-center">
        <ShoppingBagEmpty />
        <h2 className="mt-4 text-xl font-extrabold text-navy">Your cart is empty</h2>
        <p className="mt-1 text-muted-foreground">
          Add a concentrator or accessory before checking out.
        </p>
        <Link
          to="/shop"
          className="mt-5 inline-flex h-11 items-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Shop concentrators
        </Link>
      </div>
    );
  }

  /* ------------------------------ confirmation ---------------------------- */
  if (order) {
    const firstName = order.customerName.split(" ")[0] ?? "";
    return (
      <div className="mx-auto mt-8 max-w-2xl animate-pop">
        <div className="card-soft p-6 md:p-8">
          <span className="grid size-14 place-items-center rounded-full bg-mint text-success">
            <CircleCheck className="size-7" />
          </span>
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="mt-4 text-2xl font-extrabold text-navy outline-none md:text-3xl"
          >
            {firstName
              ? `Thank you, ${firstName} — your order is confirmed`
              : "Thank you — your order is confirmed"}
          </h2>
          <p className="mt-2 text-muted-foreground">
            Thank you for choosing {store.name}. Your confirmation has been sent to{" "}
            <span className="font-semibold text-navy">{order.email}</span>.
          </p>
          <p className="mt-2 text-muted-foreground">
            {order.bankTransfer
              ? "We have received your transfer details. Once our team verifies your payment, we will ship your order right away and keep you updated by email."
              : "Your payment is securely processed now. Your order ships after we verify your prescription. We will email you at every step of the way."}
          </p>

          <dl className="mt-6 space-y-2.5 rounded-xl border border-border bg-canvas p-4 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Order number</dt>
              <dd className="font-mono text-right font-bold text-navy">{order.orderId}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Payment method</dt>
              <dd className="text-right font-semibold text-navy">{order.paymentLabel}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Delivery</dt>
              <dd className="text-right font-semibold text-navy">
                {order.deliveryMethod === "expedited"
                  ? "Expedited · 1–2 business days"
                  : "Standard · 3–5 business days"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Preferred date</dt>
              <dd className="text-right font-semibold text-navy">{formatDate(order.targetDate)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-border pt-2.5 text-base font-extrabold text-navy">
              <dt>Total</dt>
              <dd className="tabular-nums">{money(order.total)}</dd>
            </div>
          </dl>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-border p-4 text-sm">
              <p className="flex items-center gap-2 font-bold text-navy">
                <MapPin className="size-4 text-primary" /> Shipping to
              </p>
              <address className="mt-2 not-italic text-muted-foreground">
                <span className="block font-semibold text-navy">{order.customerName}</span>
                <span className="block">{order.address.line1}</span>
                {order.address.line2 && <span className="block">{order.address.line2}</span>}
                <span className="block">
                  {order.address.city}, {order.address.state} {order.address.zip}
                </span>
                <span className="block">Location: {order.locationType}</span>
              </address>
            </div>
            <div className="rounded-xl border border-border p-4 text-sm">
              <p className="flex items-center gap-2 font-bold text-navy">
                <Mail className="size-4 text-primary" /> Contact
              </p>
              <p className="mt-2 break-words text-muted-foreground">{order.email}</p>
              {order.phone && <p className="mt-1 text-muted-foreground">{order.phone}</p>}
              <p className="mt-1 text-muted-foreground">
                {order.lines.length} item{order.lines.length === 1 ? "" : "s"} in this order
              </p>
            </div>
          </div>

          {order.giftMessage && (
            <p className="mt-4 rounded-xl bg-canvas p-3 text-sm text-muted-foreground">
              <span className="font-semibold text-navy">Gift message:</span> {order.giftMessage}
            </p>
          )}

          <h3 className="mt-6 text-lg font-bold text-navy">Your items</h3>
          <ul className="mt-3 space-y-3">
            {order.lines.map((line) => (
              <li key={line.key} className="flex gap-3 rounded-xl border border-border p-3">
                <img
                  src={line.image}
                  alt=""
                  className="size-14 shrink-0 rounded-lg bg-canvas object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-snug text-navy">{line.name}</p>
                  {line.meta && <p className="text-xs text-muted-foreground">{line.meta}</p>}
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Qty {line.qty} · {money(line.price)} each
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold tabular-nums text-navy">
                  {money(line.price * line.qty)}
                </span>
              </li>
            ))}
          </ul>

          <dl className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="font-semibold tabular-nums text-navy">{money(order.subtotal)}</dd>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-success">
                <dt>Coupon ({order.coupon})</dt>
                <dd className="font-semibold tabular-nums">− {money(order.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Shipping</dt>
              <dd className="font-semibold tabular-nums text-navy">
                {order.shippingFee > 0 ? money(order.shippingFee) : "Free"}
              </dd>
            </div>
            <div className="flex justify-between border-t border-border pt-2.5 text-base font-extrabold text-navy">
              <dt>Total</dt>
              <dd className="tabular-nums">{money(order.total)}</dd>
            </div>
          </dl>

          {!order.bankTransfer && (
            <div className="mt-5 rounded-xl border border-primary/20 bg-sky p-4 text-sm text-navy">
              <p className="flex items-start gap-2 font-semibold">
                <PackageCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                Prescription next steps
              </p>
              <p className="mt-1 text-muted-foreground">
                {order.rxFileName
                  ? `We received your prescription file (${order.rxFileName}). Our team verifies most prescriptions within 1–2 business days.`
                  : "Send your prescription by email or have your doctor fax it. We verify most prescriptions within 1–2 business days. Shipping begins right after."}
              </p>
            </div>
          )}

          {/* Bank transfer: thank you → order details above → account details last. */}
          {order.bankTransfer && (
            <BankAccountDetails orderRef={order.orderId} totalLabel={money(order.total)} />
          )}

          {!order.bankTransfer && (
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/shop"
                className="inline-flex h-11 items-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Continue shopping
              </Link>
              <a
                href={store.phoneHref}
                className="inline-flex h-11 items-center gap-2 rounded-xl border-2 border-primary/25 px-5 font-semibold text-primary hover:border-primary"
              >
                <Phone className="size-4" /> Call {store.phone}
              </a>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* -------------------------------- form --------------------------------- */
  const control = (invalid: boolean) =>
    cn(
      "h-12 w-full rounded-xl border bg-background px-3.5 text-navy outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/20",
      invalid ? "border-highlight" : "border-border",
    );

  const describedBy = (id: string, error?: string, hint?: string) =>
    error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px] lg:items-start">
      {/* ------------------------------- form -------------------------------- */}
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6">
        {summaryVisible && Object.keys(errors).length > 0 && (
          <div
            role="alert"
            aria-live="assertive"
            className="rounded-xl border border-highlight/40 bg-mint p-4 text-sm"
          >
            <p className="flex items-center gap-2 font-bold text-highlight">
              <AlertCircle className="size-4" /> Please review the highlighted fields
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-navy">
              {Object.entries(errors).map(([key, message]) => (
                <li key={key}>
                  <button
                    type="button"
                    className="text-left underline-offset-2 hover:underline"
                    onClick={() =>
                      document.getElementById(ERROR_FIELD_ID[key as ErrorKey])?.focus()
                    }
                  >
                    {message}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Contact */}
        <section className="card-soft p-5 md:p-6">
          <h2 className="text-lg font-bold text-navy">1. Contact</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            We use this for your order confirmation and prescription follow-up.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="co-email" className="text-sm font-semibold text-navy">
                Email{" "}
                <span className="text-highlight" aria-hidden="true">
                  *
                </span>
                <span className="sr-only"> (required)</span>
              </label>
              <input
                id="co-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={fields.email}
                onChange={(e) => update("email", e.target.value)}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={describedBy("co-email", errors.email)}
                className={cn(control(Boolean(errors.email)), "mt-1.5")}
              />
              {errors.email && (
                <p
                  id="co-email-error"
                  role="alert"
                  className="mt-1.5 text-sm font-medium text-highlight"
                >
                  {errors.email}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="co-phone" className="text-sm font-semibold text-navy">
                Phone <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <input
                id="co-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={fields.phone}
                onChange={(e) => update("phone", e.target.value)}
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={describedBy("co-phone", errors.phone)}
                className={cn(control(Boolean(errors.phone)), "mt-1.5")}
              />
              {errors.phone && (
                <p
                  id="co-phone-error"
                  role="alert"
                  className="mt-1.5 text-sm font-medium text-highlight"
                >
                  {errors.phone}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Prescription */}
        <section className="card-soft p-5 md:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-navy">2. Prescription</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Portable oxygen concentrators are prescription (Rx-only) medical devices in the USA.
              </p>
            </div>
          </div>
          <p className="mt-2 rounded-xl bg-canvas p-3 text-xs text-muted-foreground">
            Contact us directly — <span className="font-semibold text-navy">{store.name}</span> ·{" "}
            <a
              href={`mailto:${store.email}`}
              className="font-semibold text-primary hover:underline"
            >
              {store.email}
            </a>{" "}
            ·{" "}
            <a href={store.phoneHref} className="font-semibold text-primary hover:underline">
              {store.phone}
            </a>
          </p>

          <label
            htmlFor="co-acknowledge"
            className="mt-4 flex items-start gap-3 rounded-xl border border-border bg-canvas p-3"
          >
            <input
              id="co-acknowledge"
              type="checkbox"
              checked={fields.acknowledged}
              onChange={(e) => update("acknowledged", e.target.checked)}
              aria-invalid={Boolean(errors.acknowledged)}
              aria-describedby={describedBy("co-acknowledge", errors.acknowledged)}
              className="mt-0.5 size-5 shrink-0 rounded border-border text-primary focus:ring-primary/30"
            />
            <span className="text-sm text-navy">
              This is a prescription device. I understand it ships after verification.
            </span>
          </label>
          {errors.acknowledged && (
            <p
              id="co-acknowledge-error"
              role="alert"
              className="mt-1.5 text-sm font-medium text-highlight"
            >
              {errors.acknowledged}
            </p>
          )}

          <fieldset className="mt-4">
            <legend className="text-sm font-semibold text-navy">
              How will you send your prescription?
            </legend>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label
                htmlFor="co-rx-now"
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-semibold",
                  !fields.sendLater
                    ? "border-primary bg-sky text-primary"
                    : "border-border text-navy",
                )}
              >
                <input
                  id="co-rx-now"
                  type="radio"
                  name="rx-method"
                  checked={!fields.sendLater}
                  onChange={() => {
                    update("sendLater", false);
                    setErrors((c) => {
                      const n = { ...c };
                      delete n.rxFile;
                      return n;
                    });
                  }}
                  className="size-4"
                />
                Upload now
              </label>
              <label
                htmlFor="co-rx-later"
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-semibold",
                  fields.sendLater
                    ? "border-primary bg-sky text-primary"
                    : "border-border text-navy",
                )}
              >
                <input
                  id="co-rx-later"
                  type="radio"
                  name="rx-method"
                  checked={fields.sendLater}
                  onChange={() => {
                    update("sendLater", true);
                    setErrors((c) => {
                      const n = { ...c };
                      delete n.rxFile;
                      return n;
                    });
                  }}
                  className="size-4"
                />
                Send it later
              </label>
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("o2go:open-chat", {
                      detail: { message: "I need help with my prescription" },
                    }),
                  )
                }
                className="inline-flex h-[38px] shrink-0 cursor-pointer items-center gap-2 rounded-xl border-2 border-primary/25 px-3 text-sm font-semibold text-primary hover:border-primary"
              >
                <HelpCircle className="size-4" /> Need help?
              </button>
            </div>
          </fieldset>

          {!fields.sendLater && (
            <div className="mt-4">
              <label htmlFor="co-file" className="text-sm font-semibold text-navy">
                Prescription file{" "}
                <span className="text-highlight" aria-hidden="true">
                  *
                </span>
                <span className="sr-only"> (required)</span>
              </label>
              <input
                id="co-file"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  rxUploadRef.current = null;
                  if (!file) {
                    update("fileName", "");
                    return;
                  }
                  const allowed = ["application/pdf", "image/jpeg", "image/png"];
                  if (!allowed.includes(file.type)) {
                    setErrors((c) => ({ ...c, rxFile: "Use a PDF, JPG or PNG file." }));
                    return;
                  }
                  if (file.size > 10 * 1024 * 1024) {
                    setErrors((c) => ({ ...c, rxFile: "The file must be under 10 MB." }));
                    return;
                  }
                  setErrors((c) => ({ ...c, rxFile: "" }));
                  update("fileName", file.name);
                  // Upload the file bytes so the prescription can be stored and reviewed.
                  const form = new FormData();
                  form.append("file", file);
                  void fetch("/api/rx/upload", { method: "POST", body: form })
                    .then((res) => (res.ok ? res.json() : Promise.reject(new Error("upload"))))
                    .then((data: { key?: string; mimeType?: string; sizeBytes?: number; checksum?: string }) => {
                      if (!data.key) return;
                      rxUploadRef.current = {
                        key: data.key,
                        mimeType: data.mimeType ?? file.type,
                        sizeBytes: data.sizeBytes ?? file.size,
                        checksum: data.checksum ?? "",
                      };
                    })
                    .catch(() => {
                      setErrors((c) => ({
                        ...c,
                        rxFile: "Could not upload the prescription file. Please try again.",
                      }));
                    });
                }}
                aria-invalid={Boolean(errors.rxFile)}
                aria-describedby={describedBy(
                  "co-file",
                  errors.rxFile,
                  fields.fileName ? undefined : "co-file-hint",
                )}
                className={cn(
                  "mt-1.5 block w-full cursor-pointer rounded-xl border bg-background p-2.5 text-sm text-navy file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-primary-foreground",
                  errors.rxFile ? "border-highlight" : "border-border",
                )}
              />
              {errors.rxFile ? (
                <p
                  id="co-file-error"
                  role="alert"
                  className="mt-1.5 text-sm font-medium text-highlight"
                >
                  {errors.rxFile}
                </p>
              ) : fields.fileName ? (
                <p className="mt-1.5 flex items-center gap-1.5 text-sm text-success">
                  <CircleCheck className="size-4" /> {fields.fileName}
                </p>
              ) : (
                <p id="co-file-hint" className="mt-1.5 text-sm text-muted-foreground">
                  PDF, JPG or PNG — maximum 10 MB. Uploaded at checkout or emailed later.
                </p>
              )}
            </div>
          )}
        </section>

        {/* Shipping */}
        <section className="card-soft p-5 md:p-6">
          <h2 className="text-lg font-bold text-navy">3. Shipping address</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="co-firstname" className="text-sm font-semibold text-navy">
                First name{" "}
                <span className="text-highlight" aria-hidden="true">
                  *
                </span>
                <span className="sr-only"> (required)</span>
              </label>
              <input
                id="co-firstname"
                autoComplete="given-name"
                value={fields.firstName}
                onChange={(e) => update("firstName", e.target.value)}
                aria-invalid={Boolean(errors.firstName)}
                aria-describedby={describedBy("co-firstname", errors.firstName)}
                className={cn(control(Boolean(errors.firstName)), "mt-1.5")}
              />
              {errors.firstName && (
                <p
                  id="co-firstname-error"
                  role="alert"
                  className="mt-1.5 text-sm font-medium text-highlight"
                >
                  {errors.firstName}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="co-lastname" className="text-sm font-semibold text-navy">
                Last name{" "}
                <span className="text-highlight" aria-hidden="true">
                  *
                </span>
                <span className="sr-only"> (required)</span>
              </label>
              <input
                id="co-lastname"
                autoComplete="family-name"
                value={fields.lastName}
                onChange={(e) => update("lastName", e.target.value)}
                aria-invalid={Boolean(errors.lastName)}
                aria-describedby={describedBy("co-lastname", errors.lastName)}
                className={cn(control(Boolean(errors.lastName)), "mt-1.5")}
              />
              {errors.lastName && (
                <p
                  id="co-lastname-error"
                  role="alert"
                  className="mt-1.5 text-sm font-medium text-highlight"
                >
                  {errors.lastName}
                </p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="co-line1" className="text-sm font-semibold text-navy">
                Street address{" "}
                <span className="text-highlight" aria-hidden="true">
                  *
                </span>
                <span className="sr-only"> (required)</span>
              </label>
              <input
                id="co-line1"
                autoComplete="address-line1"
                value={fields.line1}
                onChange={(e) => update("line1", e.target.value)}
                aria-invalid={Boolean(errors.line1)}
                aria-describedby={describedBy("co-line1", errors.line1)}
                className={cn(control(Boolean(errors.line1)), "mt-1.5")}
              />
              {errors.line1 && (
                <p
                  id="co-line1-error"
                  role="alert"
                  className="mt-1.5 text-sm font-medium text-highlight"
                >
                  {errors.line1}
                </p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="co-line2" className="text-sm font-semibold text-navy">
                Apartment, suite, etc.{" "}
                <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <input
                id="co-line2"
                autoComplete="address-line2"
                value={fields.line2}
                onChange={(e) => update("line2", e.target.value)}
                className={cn(control(false), "mt-1.5")}
              />
            </div>
            <div>
              <label htmlFor="co-city" className="text-sm font-semibold text-navy">
                City{" "}
                <span className="text-highlight" aria-hidden="true">
                  *
                </span>
                <span className="sr-only"> (required)</span>
              </label>
              <input
                id="co-city"
                autoComplete="address-level2"
                value={fields.city}
                onChange={(e) => update("city", e.target.value)}
                aria-invalid={Boolean(errors.city)}
                aria-describedby={describedBy("co-city", errors.city)}
                className={cn(control(Boolean(errors.city)), "mt-1.5")}
              />
              {errors.city && (
                <p
                  id="co-city-error"
                  role="alert"
                  className="mt-1.5 text-sm font-medium text-highlight"
                >
                  {errors.city}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="co-state" className="text-sm font-semibold text-navy">
                  State{" "}
                  <span className="text-highlight" aria-hidden="true">
                    *
                  </span>
                  <span className="sr-only"> (required)</span>
                </label>
                <select
                  id="co-state"
                  autoComplete="address-level1"
                  value={fields.state}
                  onChange={(e) => update("state", e.target.value)}
                  aria-invalid={Boolean(errors.state)}
                  aria-describedby={describedBy("co-state", errors.state)}
                  className={cn(control(Boolean(errors.state)), "mt-1.5 cursor-pointer")}
                >
                  <option value="">Select a state</option>
                  {US_STATES.map((s) => (
                    <option key={s.abbr} value={s.abbr}>
                      {stateLabel(s)}
                    </option>
                  ))}
                </select>
                {errors.state && (
                  <p
                    id="co-state-error"
                    role="alert"
                    className="mt-1.5 text-sm font-medium text-highlight"
                  >
                    {errors.state}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="co-zip" className="text-sm font-semibold text-navy">
                  ZIP{" "}
                  <span className="text-highlight" aria-hidden="true">
                    *
                  </span>
                  <span className="sr-only"> (required)</span>
                </label>
                <input
                  id="co-zip"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={5}
                  value={fields.zip}
                  onChange={(e) => update("zip", e.target.value.replace(/\D/g, "").slice(0, 5))}
                  aria-invalid={Boolean(errors.zip)}
                  aria-describedby={describedBy("co-zip", errors.zip)}
                  className={cn(control(Boolean(errors.zip)), "mt-1.5")}
                />
                {errors.zip && (
                  <p
                    id="co-zip-error"
                    role="alert"
                    className="mt-1.5 text-sm font-medium text-highlight"
                  >
                    {errors.zip}
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Delivery */}
        <section className="card-soft p-5 md:p-6">
          <h2 className="text-lg font-bold text-navy">4. Delivery</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  value: "standard",
                  title: "Standard",
                  copy: `3–5 business days · ${standardShippingCents > 0 ? money(standardShippingCents / 100) : "Free"}`,
                },
                {
                  value: "expedited",
                  title: "Expedited",
                  copy: `1–2 business days · ${money(expeditedShippingCents / 100)}`,
                },
              ] as const
            ).map((option) => {
              const active = fields.method === option.value;
              return (
                <label
                  key={option.value}
                  htmlFor={`co-method-${option.value}`}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3.5",
                    active ? "border-primary bg-sky" : "border-border",
                  )}
                >
                  <input
                    id={`co-method-${option.value}`}
                    type="radio"
                    name="delivery-method"
                    checked={active}
                    onChange={() => update("method", option.value)}
                    className="mt-0.5 size-4"
                  />
                  <span>
                    <span className="block font-semibold text-navy">{option.title}</span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">
                      {option.copy}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="co-date" className="text-sm font-semibold text-navy">
                Preferred date <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <div className="mt-1.5">
                <DateField
                  id="co-date"
                  label="Preferred delivery date"
                  value={fields.targetDate}
                  onChange={(iso) => update("targetDate", iso)}
                />
              </div>
            </div>
            <div>
              <label htmlFor="co-location" className="text-sm font-semibold text-navy">
                Location type
              </label>
              <select
                id="co-location"
                value={fields.locationType}
                onChange={(e) => update("locationType", e.target.value as LocationType)}
                className={cn(control(false), "mt-1.5 cursor-pointer")}
              >
                {LOCATION_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="co-gift" className="text-sm font-semibold text-navy">
                Gift message <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <input
                id="co-gift"
                maxLength={200}
                value={fields.giftMessage}
                onChange={(e) => update("giftMessage", e.target.value)}
                className={cn(control(false), "mt-1.5")}
              />
            </div>
          </div>
        </section>

        {/* Payment */}
        <section className="card-soft p-5 md:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-navy">5. Payment</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-mint px-2.5 py-1 text-xs font-bold text-success">
              <Lock className="size-3.5" /> Secure
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose how you would like to pay.{bankEnabled ? " Bank transfer is verified manually by our team." : ""}
          </p>

          <div className="mt-4 grid gap-2">
            {PAY_METHODS.filter((m) => m.id !== "bank-transfer" || bankEnabled).map((m) => {
              const active = payMethod === m.id;
              const Icon = m.icon;
              return (
                <label
                  key={m.id}
                  htmlFor={`pay-${m.id}`}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-2.5 rounded-xl border-2 p-3 text-sm font-semibold",
                    active ? "border-primary bg-sky text-primary" : "border-border text-navy",
                  )}
                >
                  <input
                    id={`pay-${m.id}`}
                    type="radio"
                    name="pay-method"
                    checked={active}
                    onChange={() => {
                      setPayMethod(m.id);
                      setServerError("");
                    }}
                    className="size-4"
                  />
                  <Icon className="size-4 shrink-0" /> {m.label}
                </label>
              );
            })}
          </div>

          <div aria-live="polite" className="sr-only">
            {submitting ? "Processing payment…" : ""}
          </div>

          {payMethod === "bank-transfer" ? (
            <BankTransferPanel
              onProceed={() => {
                if (!validateAll()) return;
                void startBankTransfer();
              }}
            />
          ) : configLoading ? (
            <button
              type="button"
              disabled
              className="mt-4 flex h-13 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-success text-lg font-bold text-success-foreground opacity-60"
            >
              <Loader2 className="size-5 animate-spin" /> Loading payment…
            </button>
          ) : onlineAvailable ? (
            <div className="mt-4">
              <div ref={paypalContainerRef} />
              {submitting && (
                <p className="mt-3 flex items-center justify-center gap-2 text-sm font-semibold text-primary">
                  <Loader2 className="size-4 animate-spin" /> Processing payment…
                </p>
              )}
              <p className="mt-2 text-center text-xs text-muted-foreground">
                Cards, Google Pay, Apple Pay and PayPal are completed securely in the window above.
              </p>
              <noscript>
                <button
                  type="submit"
                  className="mt-3 h-12 w-full rounded-xl bg-success font-bold text-success-foreground"
                >
                  Pay {money(grandTotal)}
                </button>
              </noscript>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-highlight/30 bg-mint p-3.5 text-sm text-navy">
              <p className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 size-5 shrink-0 text-highlight" />
                <span>
                  Online card and wallet payments are not available right now. Please choose{" "}
                  <span className="font-semibold">Bank Transfer</span> or call{" "}
                  <a href={store.phoneHref} className="font-semibold text-primary hover:underline">
                    {store.phone}
                  </a>{" "}
                  to pay.
                </span>
              </p>
              <button
                type="button"
                onClick={() => setConfigAttempt((n) => n + 1)}
                className="mt-3 h-10 rounded-lg border-2 border-primary/30 px-4 text-sm font-semibold text-primary hover:border-primary"
              >
                Retry
              </button>
            </div>
          )}

          {status === "error" && serverError && (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg bg-mint p-3 text-sm font-semibold text-highlight"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              {serverError}
            </p>
          )}

          {/* Coupon */}
          <div className="mt-5 rounded-xl border border-dashed border-border bg-canvas p-4">
            <label
              htmlFor="co-coupon"
              className="flex items-center gap-2 text-sm font-bold text-navy"
            >
              <Tag className="size-4 text-primary" /> Got a coupon? Apply it here
            </label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <input
                id="co-coupon"
                value={couponInput}
                onChange={(e) => {
                  setCouponInput(e.target.value);
                  setCouponError("");
                }}
                placeholder="Enter coupon code"
                className={cn(control(false), "sm:flex-1")}
              />
              <button
                type="button"
                onClick={applyCoupon}
                className="h-12 shrink-0 rounded-xl border-2 border-primary/30 px-5 font-semibold text-primary hover:border-primary"
              >
                Apply
              </button>
            </div>
            {couponError && (
              <p role="alert" className="mt-1.5 text-sm font-medium text-highlight">
                {couponError}
              </p>
            )}
            {appliedCoupon && couponRule && (
              <p className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-success">
                <CircleCheck className="size-4" /> {appliedCoupon} applied —{" "}
                {couponRule.kind === "percent"
                  ? `${couponRule.value}% off`
                  : `${money(couponRule.value)} off`}
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponInput("");
                  }}
                  className="ml-1 text-xs font-semibold text-muted-foreground underline-offset-2 hover:underline"
                >
                  Remove
                </button>
              </p>
            )}
          </div>
        </section>

        {/* Trust row */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="size-4 text-success" /> SSL-encrypted checkout
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Truck className="size-4 text-primary" /> Free shipping
          </span>
          <a
            href={store.phoneHref}
            className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
          >
            <Phone className="size-4" /> {store.phone}
          </a>
          <a href={`mailto:${store.email}`} className="font-semibold text-primary hover:underline">
            {store.email}
          </a>
        </div>
      </form>

      {/* ----------------------------- summary ------------------------------ */}
      <aside className="lg:sticky lg:top-24">
        <div className="card-soft p-5">
          <h2 className="text-lg font-extrabold text-navy">Order summary</h2>

          {lines.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">Your cart is empty.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {lines.map((line) => (
                <li key={line.key} className="flex gap-3">
                  <img
                    src={line.image}
                    alt=""
                    className="size-14 shrink-0 rounded-lg bg-canvas object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-snug text-navy">{line.name}</p>
                    {line.meta && <p className="text-xs text-muted-foreground">{line.meta}</p>}
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex items-center rounded-lg border border-border">
                        <button
                          type="button"
                          aria-label={`Decrease quantity of ${line.name}`}
                          onClick={() => setQty(line.key, line.qty - 1)}
                          className="grid size-7 place-items-center text-navy"
                        >
                          <Minus className="size-3.5" />
                        </button>
                        <span className="w-6 text-center text-sm font-semibold tabular-nums">
                          {line.qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity of ${line.name}`}
                          onClick={() => setQty(line.key, line.qty + 1)}
                          className="grid size-7 place-items-center text-navy"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        aria-label={`Remove ${line.name}`}
                        className="grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-canvas hover:text-highlight"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-navy">
                    {money(line.price * line.qty)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <dl className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="font-semibold tabular-nums text-navy">{money(subtotal)}</dd>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-success">
                <dt>Coupon ({appliedCoupon})</dt>
                <dd className="font-semibold tabular-nums">− {money(discount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Shipping</dt>
              <dd className="font-semibold tabular-nums text-navy">
                {shippingFee > 0 ? money(shippingFee) : "Free"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Tax</dt>
              <dd className="text-right font-semibold text-muted-foreground">
                Calculated at payment
              </dd>
            </div>
            <div className="flex justify-between border-t border-border pt-3 text-base font-extrabold text-navy">
              <dt>Total</dt>
              <dd className="tabular-nums">{money(grandTotal)}</dd>
            </div>
          </dl>

          <p className="mt-4 rounded-xl bg-mint p-3 text-xs font-semibold text-accent-foreground">
            ★ Free shipping · Ships after prescription verification (1–2 business days).
          </p>
        </div>
      </aside>
    </div>
  );
}

function ShoppingBagEmpty() {
  return (
    <span className="mx-auto grid size-14 place-items-center rounded-full bg-canvas text-muted-foreground">
      <PackageCheck className="size-7" />
    </span>
  );
}
