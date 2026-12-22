import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  CircleAlert,
  CircleCheck,
  Clock,
  Headphones,
  PackageCheck,
  PackageSearch,
  Search,
  Truck,
} from "lucide-react";
import { money, store } from "@/lib/catalog";
import { Crumbs } from "@/components/site/Blocks";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/order-status")({
  head: () => ({
    meta: [
      { title: "Track Your Order | O2 Go" },
      {
        name: "description",
        content:
          "Check the status of your O2 Go order with your order number and email address.",
      },
      { property: "og:title", content: "Track Your Order | O2 Go" },
      { property: "og:description", content: "Check your O2 Go order status in seconds." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: OrderStatus,
});

type StatusItem = {
  name: string;
  kind: string;
  qty: number;
  lineTotalCents: number;
};

type TrackedOrder = {
  reference: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  createdAt: string;
  updatedAt: string;
  customerName: string;
  shippingCity: string;
  shippingState: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  couponCode: string;
  items: StatusItem[];
};

const STATUS_META: Record<string, { label: string; tone: "yellow" | "green" | "blue" | "red"; note: string }> = {
  pending: {
    label: "Order received",
    tone: "yellow",
    note: "We have your order and are reviewing it. A specialist will confirm it shortly.",
  },
  confirmed: {
    label: "Confirmed",
    tone: "green",
    note: "Your order is confirmed. We are getting your equipment ready for shipment.",
  },
  shipped: {
    label: "Shipped",
    tone: "blue",
    note: "Your order is on the way. You will receive tracking details by email.",
  },
  delivered: {
    label: "Delivered",
    tone: "green",
    note: "Your order has been delivered. Enjoy your equipment!",
  },
  cancelled: {
    label: "Cancelled",
    tone: "red",
    note: "This order was cancelled. Contact us if you have any questions or want to reorder.",
  },
  error: {
    label: "Payment issue",
    tone: "red",
    note: "Something went wrong with this order. Please contact us so we can help fix it.",
  },
};

const TONE_BADGE: Record<string, string> = {
  yellow: "bg-amber-100 text-amber-800 border-amber-200",
  green: "bg-emerald-100 text-emerald-800 border-emerald-200",
  blue: "bg-sky-100 text-sky-800 border-sky-200",
  red: "bg-red-100 text-red-700 border-red-200",
};

const STEPS = [
  { key: "placed", label: "Order placed", icon: CircleCheck },
  { key: "confirmed", label: "Confirmed", icon: PackageCheck },
  { key: "shipped", label: "Shipped", icon: Truck },
  { key: "delivered", label: "Delivered", icon: PackageCheck },
] as const;

function stepIndex(status: string): number {
  if (status === "confirmed") return 1;
  if (status === "shipped") return 2;
  if (status === "delivered") return 3;
  return 0;
}

function formatDate(raw: string): string {
  if (!raw) return "—";
  const date = new Date(raw.includes("T") ? raw : raw.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function initialQuery(): { reference: string; email: string } {
  if (typeof window === "undefined") return { reference: "", email: "" };
  const params = new URLSearchParams(window.location.search);
  return {
    reference: params.get("reference") ?? "",
    email: params.get("email") ?? "",
  };
}

function OrderStatus() {
  const initial = initialQuery();
  const [reference, setReference] = useState(initial.reference);
  const [email, setEmail] = useState(initial.email);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const lookup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setOrder(null);
    const ref = reference.trim();
    const mail = email.trim();
    if (!ref || !mail) {
      setError("Please enter your order number and the email used at checkout.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/order-status", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reference: ref, email: mail }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        order?: TrackedOrder;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.order) {
        setError(data.message || data.error || "We could not find an order with those details.");
        return;
      }
      setOrder(data.order);
    } catch {
      setError("Could not reach the order service. Please try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  const meta = order ? (STATUS_META[order.status] ?? STATUS_META["pending"]) : null;
  const currentStep = order ? stepIndex(order.status) : 0;
  const isProblem = order?.status === "cancelled" || order?.status === "error";

  return (
    <div className="container-x py-10">
      <Crumbs items={[{ label: "Track Order" }]} />
      <div className="mt-4 max-w-2xl animate-fade-up">
        <h1 className="text-4xl font-extrabold text-navy md:text-5xl">Track Your Order</h1>
        <span className="mt-3 block h-1 w-12 rounded-full bg-success" />
        <p className="mt-4 text-lg text-muted-foreground">
          Enter your order number and the email address you used at checkout to see the latest
          status of your order.
        </p>
      </div>

      <div className="mt-8 grid max-w-4xl gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <form onSubmit={lookup} className="card-soft p-5 md:p-6" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-navy">
                Order number
                <input
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  placeholder="e.g. O2G-2026-AB12CD"
                  autoComplete="off"
                  className="mt-1.5 h-12 w-full rounded-xl border border-border bg-white px-3 font-mono text-sm text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>
              <label className="block text-sm font-semibold text-navy">
                Email address
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="mt-1.5 h-12 w-full rounded-xl border border-border bg-white px-3 text-sm text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>
            </div>
            {error && (
              <p
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" /> {error}
              </p>
            )}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-6 font-semibold text-primary-foreground shadow-card hover:bg-primary/90 disabled:opacity-60"
              >
                <Search className="size-4" /> {busy ? "Checking…" : "Check order status"}
              </button>
              <span className="text-xs text-muted-foreground">
                Your order number is in your confirmation email.
              </span>
            </div>
          </form>

          {order && meta && (
            <section aria-live="polite" className="card-soft overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-canvas px-5 py-4 md:px-6">
                <div>
                  <p className="font-mono text-xs font-semibold text-muted-foreground">
                    {order.reference}
                  </p>
                  <h2 className="mt-0.5 text-xl font-extrabold text-navy">
                    {order.customerName ? `Hi ${order.customerName.split(" ")[0]}, ` : ""}
                    here is your order
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Placed {formatDate(order.createdAt)}
                  </p>
                </div>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-bold",
                    TONE_BADGE[meta.tone],
                  )}
                >
                  {isProblem ? <CircleAlert className="size-4" /> : <PackageSearch className="size-4" />}
                  {meta.label}
                </span>
              </div>

              <div className="px-5 py-5 md:px-6">
                <p className="text-sm font-medium text-navy">{meta.note}</p>

                {!isProblem && (
                  <ol className="mt-6 grid grid-cols-4 gap-2">
                    {STEPS.map((step, index) => {
                      const done = index <= currentStep;
                      return (
                        <li key={step.key} className="flex flex-col items-center text-center">
                          <span
                            className={cn(
                              "grid size-10 place-items-center rounded-full border-2",
                              done
                                ? "border-success bg-success text-success-foreground"
                                : "border-border bg-white text-muted-foreground",
                            )}
                          >
                            <step.icon className="size-5" />
                          </span>
                          <span
                            className={cn(
                              "mt-2 text-xs font-semibold sm:text-sm",
                              done ? "text-navy" : "text-muted-foreground",
                            )}
                          >
                            {step.label}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}

                <div className="mt-6 rounded-2xl border border-border">
                  <div className="border-b border-border px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Items
                  </div>
                  <ul className="divide-y divide-border">
                    {order.items.map((item, index) => (
                      <li key={`${item.name}-${index}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                        <span className="font-semibold text-navy">
                          {item.name}
                          {item.qty > 1 ? ` × ${item.qty}` : ""}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-navy">
                          {money(item.lineTotalCents / 100)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <dl className="space-y-1.5 border-t border-border bg-canvas px-4 py-3 text-sm">
                    <div className="flex justify-between text-muted-foreground">
                      <dt>Subtotal</dt>
                      <dd className="tabular-nums">{money(order.subtotalCents / 100)}</dd>
                    </div>
                    {order.discountCents > 0 && (
                      <div className="flex justify-between font-semibold text-success">
                        <dt>Discount{order.couponCode ? ` (${order.couponCode})` : ""}</dt>
                        <dd className="tabular-nums">−{money(order.discountCents / 100)}</dd>
                      </div>
                    )}
                    <div className="flex justify-between text-muted-foreground">
                      <dt>Shipping</dt>
                      <dd className="tabular-nums">
                        {order.shippingCents > 0 ? money(order.shippingCents / 100) : "Free"}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-border pt-1.5 text-base font-extrabold text-navy">
                      <dt>Total</dt>
                      <dd className="tabular-nums">{money(order.totalCents / 100)}</dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    Payment:{" "}
                    <span className="font-semibold capitalize text-navy">
                      {order.paymentMethod.replace(/-/g, " ") || "—"}
                    </span>{" "}
                    ({order.paymentStatus || "pending"})
                  </span>
                  {order.shippingCity && (
                    <span>
                      Ship to:{" "}
                      <span className="font-semibold text-navy">
                        {order.shippingCity}
                        {order.shippingState ? `, ${order.shippingState}` : ""}
                      </span>
                    </span>
                  )}
                  <span>Last updated {formatDate(order.updatedAt)}</span>
                </div>
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl bg-navy p-5 text-navy-foreground">
            <Headphones className="size-6 text-success" />
            <h2 className="mt-2 text-lg font-bold">Need a hand with your order?</h2>
            <p className="mt-1 text-sm text-navy-foreground/75">
              Our oxygen specialists can check prescriptions, shipping and payment questions.
            </p>
            <a
              href={store.phoneHref}
              className="mt-4 flex h-11 items-center justify-center gap-2 rounded-xl bg-success font-bold text-success-foreground hover:bg-success/90"
            >
              Call {store.phone}
            </a>
            <Link
              to="/contact"
              className="mt-2 flex h-11 items-center justify-center rounded-xl border border-white/25 font-semibold text-navy-foreground hover:border-white/60"
            >
              Send us a message
            </Link>
          </div>
          <div className="card-soft flex items-start gap-3 p-4 text-sm">
            <Clock className="mt-0.5 size-5 shrink-0 text-primary" />
            <p className="text-muted-foreground">
              Order status updates automatically as soon as our team confirms, ships or delivers
              your order.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
