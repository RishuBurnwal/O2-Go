import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  CircleCheck,
  LogOut,
  Package,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { money } from "@/lib/catalog";
import { customerFetch, type CustomerOrder } from "@/lib/customer-client";
import { useCustomerAuth } from "@/components/site/CustomerAuth";
import { Crumbs } from "@/components/site/Blocks";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/account")({
  head: () => ({
    meta: [
      { title: "My Account | O2 Go" },
      {
        name: "description",
        content: "Sign in to track your O2 Go orders and manage your account details.",
      },
      { property: "og:title", content: "My Account | O2 Go" },
      { property: "og:description", content: "Track your O2 Go orders and manage your account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Account,
});

type Mode = "login" | "register";

function Account() {
  const { ready, user, signIn, register, signOut } = useCustomerAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");

  const [orders, setOrders] = useState<CustomerOrder[] | null>(null);
  const [ordersError, setOrdersError] = useState("");

  useEffect(() => {
    if (!user) {
      setOrders(null);
      return;
    }
    let cancelled = false;
    setOrdersError("");
    customerFetch<{ orders: CustomerOrder[] }>("/api/customer/orders")
      .then((data) => {
        if (!cancelled) setOrders(data.orders ?? []);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setOrders([]);
        setOrdersError(err instanceof Error ? err.message : "Could not load your orders.");
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!ready) {
    return (
      <div className="container-x grid min-h-[40vh] place-items-center py-20 text-sm font-semibold text-muted-foreground">
        Loading your account…
      </div>
    );
  }

  if (user) {
    return (
      <div className="container-x py-10">
        <Crumbs items={[{ label: "My Account" }]} />
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl animate-fade-up">
            <h1 className="text-4xl font-extrabold text-navy md:text-5xl">
              Hi, {user.name.split(/\s+/)[0]}.
            </h1>
            <span className="mt-3 block h-1 w-12 rounded-full bg-success" />
            <p className="mt-3 text-muted-foreground">
              Signed in as <span className="font-semibold text-navy">{user.email}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-border px-4 font-semibold text-navy hover:border-primary hover:text-primary"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">
          <section aria-labelledby="orders-heading" className="min-w-0">
            <h2 id="orders-heading" className="flex items-center gap-2 text-xl font-bold text-navy">
              <Package className="size-5 text-primary" /> Your orders
            </h2>
            {ordersError && (
              <p role="alert" className="mt-3 text-sm font-medium text-highlight">
                {ordersError}
              </p>
            )}
            {orders === null ? (
              <p className="mt-4 text-sm text-muted-foreground">Loading orders…</p>
            ) : orders.length === 0 ? (
              <div className="card-soft mt-4 p-6">
                <p className="font-semibold text-navy">No orders yet</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Orders placed with this email address will appear here.
                </p>
                <Link
                  to="/shop"
                  className="mt-4 inline-flex h-11 items-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  Browse concentrators
                </Link>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {orders.map((order) => (
                  <li key={order.reference} className="card-soft flex flex-wrap items-center justify-between gap-4 p-5">
                    <div>
                      <p className="font-mono font-bold text-navy">{order.reference}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Placed {order.createdAt}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-navy">{money(order.totalCents / 100)}</p>
                      <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {order.status} · {order.paymentStatus}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <aside className="space-y-4">
            <div className="card-soft p-5">
              <h2 className="flex items-center gap-2 font-bold text-navy">
                <UserRound className="size-5 text-primary" /> Account details
              </h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div>
                  <dt className="text-muted-foreground">Name</dt>
                  <dd className="font-semibold text-navy">{user.name}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Email</dt>
                  <dd className="break-words font-semibold text-navy">{user.email}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Phone</dt>
                  <dd className="font-semibold text-navy">{user.phone || "—"}</dd>
                </div>
              </dl>
            </div>
            <div className="rounded-2xl bg-navy p-5 text-navy-foreground">
              <ShieldCheck className="size-6 text-success" />
              <p className="mt-2 font-bold">Need help with an order?</p>
              <p className="mt-1 text-sm text-navy-foreground/75">
                Our care team replies within one business day.
              </p>
              <Link
                to="/need-help"
                className="mt-4 inline-flex h-11 items-center rounded-xl bg-success px-5 font-bold text-success-foreground hover:bg-success/90"
              >
                Get help
              </Link>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  const submitLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await signIn(loginEmail.trim(), loginPassword);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitRegister = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await register({
        name: regName.trim(),
        email: regEmail.trim(),
        phone: regPhone.trim(),
        password: regPassword,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create your account.");
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "mt-1.5 h-12 w-full rounded-xl border border-border bg-background px-3.5 text-navy outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/20";

  return (
    <div className="container-x py-10">
      <Crumbs items={[{ label: "My Account" }]} />
      <div className="mt-4 max-w-2xl animate-fade-up">
        <h1 className="text-4xl font-extrabold text-navy md:text-5xl">My Account</h1>
        <span className="mt-3 block h-1 w-12 rounded-full bg-success" />
        <p className="mt-4 text-lg text-muted-foreground">
          Sign in or create an account to track your orders and reorder faster.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_360px]">
        <div className="card-soft p-6 md:p-8">
          <div className="flex gap-2 rounded-xl bg-canvas p-1">
            {(
              [
                ["login", "Sign in"],
                ["register", "Create account"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setMode(value);
                  setError("");
                }}
                aria-pressed={mode === value}
                className={cn(
                  "flex-1 rounded-lg px-4 py-2.5 text-sm font-bold transition-colors",
                  mode === value
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-navy",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === "login" ? (
            <form onSubmit={submitLogin} noValidate className="mt-6 space-y-4">
              <div>
                <label htmlFor="login-email" className="text-sm font-semibold text-navy">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={loginEmail}
                  onChange={(event) => setLoginEmail(event.target.value)}
                  placeholder="jane@example.com"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="login-password" className="text-sm font-semibold text-navy">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                  placeholder="Your password"
                  className={inputClass}
                />
              </div>
              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-highlight/40 bg-highlight/10 px-4 py-3 text-sm font-semibold text-highlight"
                >
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-bold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Signing in…" : "Sign in"}
              </button>
            </form>
          ) : (
            <form onSubmit={submitRegister} noValidate className="mt-6 space-y-4">
              <div>
                <label htmlFor="reg-name" className="text-sm font-semibold text-navy">
                  Full name
                </label>
                <input
                  id="reg-name"
                  autoComplete="name"
                  required
                  value={regName}
                  onChange={(event) => setRegName(event.target.value)}
                  placeholder="Jane Smith"
                  className={inputClass}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-email" className="text-sm font-semibold text-navy">
                    Email address
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={regEmail}
                    onChange={(event) => setRegEmail(event.target.value)}
                    placeholder="jane@example.com"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="reg-phone" className="text-sm font-semibold text-navy">
                    Phone
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    autoComplete="tel"
                    value={regPhone}
                    onChange={(event) => setRegPhone(event.target.value)}
                    placeholder="(555) 123-4567"
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="reg-password" className="text-sm font-semibold text-navy">
                  Password
                </label>
                <input
                  id="reg-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(event) => setRegPassword(event.target.value)}
                  placeholder="At least 6 characters"
                  className={inputClass}
                />
              </div>
              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-highlight/40 bg-highlight/10 px-4 py-3 text-sm font-semibold text-highlight"
                >
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-bold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Creating account…" : "Create account"}
              </button>
              <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" />
                By creating an account you agree to our Terms of Service and Privacy Policy.
              </p>
            </form>
          )}
        </div>

        <aside className="space-y-4">
          <div className="card-soft p-5">
            <ShieldCheck className="size-6 text-primary" />
            <p className="mt-2 font-bold text-navy">Why create an account?</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li>Track every order in one place</li>
              <li>Faster checkout with saved details</li>
              <li>Quick access to prescription updates</li>
            </ul>
          </div>
          <div className="rounded-2xl bg-navy p-5 text-navy-foreground">
            <p className="font-bold">Guest checkout is always available</p>
            <p className="mt-1 text-sm text-navy-foreground/75">
              No account needed to place an order — we confirm by email.
            </p>
            <Link
              to="/shop"
              className="mt-4 inline-flex h-11 items-center rounded-xl bg-success px-5 font-bold text-success-foreground hover:bg-success/90"
            >
              Start shopping
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
