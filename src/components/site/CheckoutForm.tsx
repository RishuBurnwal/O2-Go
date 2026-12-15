import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CircleCheck,
  CreditCard,
  Loader2,
  Lock,
  PackageCheck,
  Phone,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { money, store } from "@/lib/catalog";
import type { CheckoutLineInput, CheckoutPayload } from "@/lib/checkout";
import { useCart, type LocationType } from "./cart";
import { cn } from "@/lib/utils";

const LOCATION_TYPES: LocationType[] = ["House", "Apartment", "Business", "Hospital"];
const EXPEDITED_SHIPPING = 49;

type DeliveryMethod = "standard" | "expedited";

type Fields = {
  email: string;
  phone: string;
  fullName: string;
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
  | "fullName"
  | "line1"
  | "city"
  | "state"
  | "zip"
  | "acknowledged"
  | "rxFile";

type Errors = Partial<Record<ErrorKey, string>>;

type Confirmation = { orderId: string; deliveryDate: string; total: string };

const ERROR_FIELD_ID: Record<ErrorKey, string> = {
  email: "co-email",
  phone: "co-phone",
  fullName: "co-fullname",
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

  if (fields.fullName.trim().length < 2) errors.fullName = "Please enter your full name.";
  if (!fields.line1.trim()) errors.line1 = "Please enter your street address.";
  if (!fields.city.trim()) errors.city = "Please enter your city.";
  if (!/^[A-Za-z]{2}$/.test(fields.state.trim()))
    errors.state = "Use the 2-letter state code (for example CA).";
  if (!/^\d{5}(-\d{4})?$/.test(fields.zip.trim()))
    errors.zip = "Enter a valid ZIP code (for example 91203).";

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
    )}&currency=USD&intent=authorize&components=buttons`;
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
  const {
    lines,
    total,
    clear,
    zip: cartZip,
    deliveryDate,
    locationType: cartLocation,
    giftMessage: cartGift,
  } = useCart();

  const [fields, setFields] = useState<Fields>(() => ({
    email: "",
    phone: "",
    fullName: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    // Only prefill a ZIP the validator accepts; the cart default "1004" is invalid.
    zip: /^\d{5}(-\d{4})?$/.test(cartZip) ? cartZip : "",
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
  const [serverTotal, setServerTotal] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  // Payment config is owned by the server (see /api/checkout/config) so the
  // demo/real decision can never diverge from what the server will actually do.
  const [config, setConfig] = useState<{ demo: boolean; clientId: string | null } | null>(null);
  const [configFailed, setConfigFailed] = useState(false);
  const [configAttempt, setConfigAttempt] = useState(0);

  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const paypalContainerRef = useRef<HTMLDivElement>(null);
  const clearedRef = useRef(false);
  const sessionIdRef = useRef("");
  if (!sessionIdRef.current) sessionIdRef.current = newSessionId();

  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;

  const demo = config?.demo === true;
  const paypalClientId = config && !config.demo ? (config.clientId ?? "") : "";
  const configLoading = config === null && !configFailed;
  // Real mode with no public client id means we cannot render PayPal Buttons.
  const realUnavailable = config !== null && !config.demo && !paypalClientId;
  const submitting = status === "submitting";

  // Fetch the authoritative demo/real state from the server on mount.
  useEffect(() => {
    let cancelled = false;
    setConfigFailed(false);
    fetch("/api/checkout/config")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("config"))))
      .then((data: unknown) => {
        if (cancelled) return;
        const value = data as { demo?: unknown; clientId?: unknown };
        setConfig({
          demo: value.demo === true,
          clientId: typeof value.clientId === "string" && value.clientId ? value.clientId : null,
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
    lines: buildPayloadLines(),
    contact: {
      email: source.email.trim(),
      ...(source.phone.trim() ? { phone: source.phone.trim() } : {}),
    },
    shipping: {
      fullName: source.fullName.trim(),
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
    },
  });

  const completeSuccess = (orderId: string, amountValue: string) => {
    if (!clearedRef.current) {
      clearedRef.current = true;
      clear();
    }
    setConfirmation({
      orderId,
      deliveryDate: fieldsRef.current.targetDate,
      total: amountValue,
    });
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
    if (data.amount?.value) setServerTotal(data.amount.value);
    return data.orderId;
  };

  const runCapture = async (orderId: string, payload: CheckoutPayload): Promise<string> => {
    const res = await fetch("/api/checkout/paypal/capture", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: sessionIdRef.current, orderId, payload }),
    });
    const data = (await res.json()) as {
      status?: string;
      amount?: { value?: string };
      message?: string;
    };
    if (!res.ok || data.status !== "COMPLETED")
      throw new Error(data.message ?? "We could not complete the payment.");
    return data.amount?.value ?? "";
  };

  const startPayment = async () => {
    setStatus("submitting");
    setServerError("");
    setSummaryVisible(false);
    try {
      const payload = buildPayload(fieldsRef.current);
      const orderId = await runCreate(payload);
      const amountValue = await runCapture(orderId, payload);
      completeSuccess(orderId, amountValue);
    } catch (error) {
      setStatus("error");
      setServerError(error instanceof Error ? error.message : "Something went wrong. Please retry.");
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = validate(fieldsRef.current);
    setErrors(next);
    const invalidKeys = Object.keys(next) as ErrorKey[];
    if (invalidKeys.length > 0) {
      setSummaryVisible(true);
      const first = invalidKeys[0];
      window.requestAnimationFrame(() => {
        if (!first) return;
        const el = document.getElementById(ERROR_FIELD_ID[first]);
        el?.focus();
      });
      return;
    }
    void startPayment();
  };

  // Real PayPal Buttons (only when VITE_PAYPAL_CLIENT_ID is configured).
  useEffect(() => {
    if (demo || !paypalClientId) return;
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
              const amountValue = await runCapture(data.orderID, buildPayload(fieldsRef.current));
              completeSuccess(data.orderID, amountValue);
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
  }, [demo, paypalClientId]);

  // Move focus to the confirmation heading on success.
  useEffect(() => {
    if (status === "success") headingRef.current?.focus();
  }, [status]);

  /* --------------------------- empty-cart guard --------------------------- */
  if (!confirmation && lines.length === 0) {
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
  if (confirmation) {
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
            Thank you — your order is confirmed
          </h2>
          <p className="mt-2 text-muted-foreground">
            {demo
              ? "This was a demo payment, so no card was charged. Here is your order summary."
              : "Your payment is authorized and will be charged after we verify your prescription."}
          </p>

          <dl className="mt-6 space-y-2.5 rounded-xl border border-border bg-canvas p-4 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Order number</dt>
              <dd className="font-mono text-right font-bold text-navy">{confirmation.orderId}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Delivery date</dt>
              <dd className="text-right font-semibold text-navy">
                {formatDate(confirmation.deliveryDate)}
              </dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-border pt-2.5 text-base font-extrabold text-navy">
              <dt>Total</dt>
              <dd className="tabular-nums">
                {confirmation.total ? `$${confirmation.total}` : "—"}
              </dd>
            </div>
          </dl>

          <div className="mt-5 rounded-xl border border-primary/20 bg-sky p-4 text-sm text-navy">
            <p className="flex items-start gap-2 font-semibold">
              <PackageCheck className="mt-0.5 size-4 shrink-0 text-primary" />
              Prescription next steps
            </p>
            <p className="mt-1 text-muted-foreground">
              {fields.fileName
                ? `We received your prescription file (${fields.fileName}). Our team verifies most prescriptions within 1–2 business days.`
                : "Send your prescription by email or have your doctor fax it. We verify most prescriptions within 1–2 business days. Shipping begins right after."}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={store.phoneHref}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <Phone className="size-4" /> Call {store.phone}
            </a>
            <Link
              to="/shop"
              className="inline-flex h-11 items-center rounded-xl border-2 border-primary/25 px-5 font-semibold text-primary hover:border-primary"
            >
              Continue shopping
            </Link>
          </div>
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
                    onClick={() => document.getElementById(ERROR_FIELD_ID[key as ErrorKey])?.focus()}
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
                Email <span className="text-highlight" aria-hidden="true">*</span>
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
                <p id="co-email-error" role="alert" className="mt-1.5 text-sm font-medium text-highlight">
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
                <p id="co-phone-error" role="alert" className="mt-1.5 text-sm font-medium text-highlight">
                  {errors.phone}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Prescription */}
        <section className="card-soft p-5 md:p-6">
          <h2 className="text-lg font-bold text-navy">2. Prescription</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Portable oxygen concentrators are prescription (Rx-only) medical devices in the USA.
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
            <p id="co-acknowledge-error" role="alert" className="mt-1.5 text-sm font-medium text-highlight">
              {errors.acknowledged}
            </p>
          )}

          <fieldset className="mt-4">
            <legend className="text-sm font-semibold text-navy">How will you send your prescription?</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              <label
                htmlFor="co-rx-now"
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-semibold",
                  !fields.sendLater ? "border-primary bg-sky text-primary" : "border-border text-navy",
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
                  fields.sendLater ? "border-primary bg-sky text-primary" : "border-border text-navy",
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
            </div>
          </fieldset>

          {!fields.sendLater && (
            <div className="mt-4">
              <label htmlFor="co-file" className="text-sm font-semibold text-navy">
                Prescription file <span className="text-highlight" aria-hidden="true">*</span>
                <span className="sr-only"> (required)</span>
              </label>
              <input
                id="co-file"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={(e) => {
                  const file = e.target.files?.[0];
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
                  update("fileName", file.name);
                }}
                aria-invalid={Boolean(errors.rxFile)}
                aria-describedby={describedBy(
                  "co-file",
                  errors.rxFile,
                  // The hint paragraph is only rendered until a file is picked; once a
                  // file name is shown the hint is gone, so don't reference a dangling id.
                  fields.fileName ? undefined : "co-file-hint",
                )}
                className={cn(
                  "mt-1.5 block w-full cursor-pointer rounded-xl border bg-background p-2.5 text-sm text-navy file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-primary-foreground",
                  errors.rxFile ? "border-highlight" : "border-border",
                )}
              />
              {errors.rxFile ? (
                <p id="co-file-error" role="alert" className="mt-1.5 text-sm font-medium text-highlight">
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
            <div className="sm:col-span-2">
              <label htmlFor="co-fullname" className="text-sm font-semibold text-navy">
                Full name <span className="text-highlight" aria-hidden="true">*</span>
                <span className="sr-only"> (required)</span>
              </label>
              <input
                id="co-fullname"
                autoComplete="name"
                value={fields.fullName}
                onChange={(e) => update("fullName", e.target.value)}
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={describedBy("co-fullname", errors.fullName)}
                className={cn(control(Boolean(errors.fullName)), "mt-1.5")}
              />
              {errors.fullName && (
                <p id="co-fullname-error" role="alert" className="mt-1.5 text-sm font-medium text-highlight">
                  {errors.fullName}
                </p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="co-line1" className="text-sm font-semibold text-navy">
                Street address <span className="text-highlight" aria-hidden="true">*</span>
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
                <p id="co-line1-error" role="alert" className="mt-1.5 text-sm font-medium text-highlight">
                  {errors.line1}
                </p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="co-line2" className="text-sm font-semibold text-navy">
                Apartment, suite, etc. <span className="font-normal text-muted-foreground">(optional)</span>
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
                City <span className="text-highlight" aria-hidden="true">*</span>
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
                <p id="co-city-error" role="alert" className="mt-1.5 text-sm font-medium text-highlight">
                  {errors.city}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="co-state" className="text-sm font-semibold text-navy">
                  State <span className="text-highlight" aria-hidden="true">*</span>
                  <span className="sr-only"> (required)</span>
                </label>
                <input
                  id="co-state"
                  autoComplete="address-level1"
                  maxLength={2}
                  value={fields.state}
                  onChange={(e) => update("state", e.target.value.toUpperCase())}
                  aria-invalid={Boolean(errors.state)}
                  aria-describedby={describedBy("co-state", errors.state)}
                  className={cn(control(Boolean(errors.state)), "mt-1.5")}
                />
                {errors.state && (
                  <p id="co-state-error" role="alert" className="mt-1.5 text-sm font-medium text-highlight">
                    {errors.state}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="co-zip" className="text-sm font-semibold text-navy">
                  ZIP <span className="text-highlight" aria-hidden="true">*</span>
                  <span className="sr-only"> (required)</span>
                </label>
                <input
                  id="co-zip"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  value={fields.zip}
                  onChange={(e) => update("zip", e.target.value)}
                  aria-invalid={Boolean(errors.zip)}
                  aria-describedby={describedBy("co-zip", errors.zip)}
                  className={cn(control(Boolean(errors.zip)), "mt-1.5")}
                />
                {errors.zip && (
                  <p id="co-zip-error" role="alert" className="mt-1.5 text-sm font-medium text-highlight">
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
                { value: "standard", title: "Standard", copy: "3–5 business days · Free" },
                { value: "expedited", title: "Expedited", copy: `1–2 business days · ${money(EXPEDITED_SHIPPING)}` },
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
                    <span className="mt-0.5 block text-sm text-muted-foreground">{option.copy}</span>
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
              <input
                id="co-date"
                type="date"
                value={fields.targetDate}
                onChange={(e) => update("targetDate", e.target.value)}
                className={cn(control(false), "mt-1.5")}
              />
            </div>
            <div>
              <label htmlFor="co-location" className="text-sm font-semibold text-navy">
                Location type
              </label>
              <select
                id="co-location"
                value={fields.locationType}
                onChange={(e) => update("locationType", e.target.value as LocationType)}
                className={cn(control(false), "mt-1.5")}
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
            Payment is authorized today and charged after we verify your prescription.
          </p>

          <div aria-live="polite" className="sr-only">
            {submitting ? "Processing payment…" : ""}
          </div>

          {configLoading ? (
            <button
              type="button"
              disabled
              className="mt-4 flex h-13 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-success text-lg font-bold text-success-foreground opacity-60"
            >
              <Loader2 className="size-5 animate-spin" /> Loading payment…
            </button>
          ) : demo ? (
            <div className="mt-4">
              <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-sky p-3.5 text-sm text-navy">
                <CreditCard className="mt-0.5 size-5 shrink-0 text-primary" />
                <p>
                  <span className="font-semibold">Demo mode.</span> PayPal credentials are not
                  configured, so this run simulates a successful payment without any real charge.
                </p>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="mt-4 flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-success text-lg font-bold text-success-foreground hover:bg-success/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-5 animate-spin" /> Processing payment…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="size-5" /> Demo payment
                  </>
                )}
              </button>
            </div>
          ) : realUnavailable || configFailed ? (
            <div className="mt-4 rounded-xl border border-highlight/30 bg-mint p-3.5 text-sm text-navy">
              <p className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 size-5 shrink-0 text-highlight" />
                <span>
                  Online payment is unavailable right now. Please call{" "}
                  <a href={store.phoneHref} className="font-semibold text-primary hover:underline">
                    {store.phone}
                  </a>{" "}
                  to complete your order.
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
          ) : (
            <div className="mt-4">
              <div ref={paypalContainerRef} />
              {submitting && (
                <p className="mt-3 flex items-center justify-center gap-2 text-sm font-semibold text-primary">
                  <Loader2 className="size-4 animate-spin" /> Processing payment…
                </p>
              )}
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
        </section>

        {/* Trust row */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="size-4 text-success" /> SSL-encrypted checkout
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Truck className="size-4 text-primary" /> Free shipping
          </span>
          <a href={store.phoneHref} className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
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

          <ul className="mt-4 space-y-3">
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
                  <p className="text-xs text-muted-foreground">Qty {line.qty}</p>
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
              <dd className="font-semibold tabular-nums text-navy">{money(total)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Shipping</dt>
              <dd className="font-semibold tabular-nums text-navy">
                {fields.method === "expedited" ? money(EXPEDITED_SHIPPING) : "Free"}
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
              <dd className="tabular-nums">
                {money(total + (fields.method === "expedited" ? EXPEDITED_SHIPPING : 0))}
              </dd>
            </div>
          </dl>

          {serverTotal && (
            <p className="mt-2 text-xs text-muted-foreground">
              Server-confirmed amount: ${serverTotal}
            </p>
          )}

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
