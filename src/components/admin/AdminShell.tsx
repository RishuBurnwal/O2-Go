import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import {
  STATUS_LABELS,
  TONE_CLASS,
  TONE_DOT,
  money as formatMoney,
  statusTone as toneForStatus,
  type StatusTone,
} from "@/lib/admin-types";

export type { StatusTone };
export { statusTone, TONE_DOT } from "@/lib/admin-types";

export const STATUS_LABELS_UI: Record<string, string> = STATUS_LABELS;

export const TONE_BADGE: Record<StatusTone, string> = TONE_CLASS;

export const TONE_ROW: Record<StatusTone, string> = {
  green: "border-l-success bg-mint/40",
  yellow: "border-l-amber-400 bg-amber-50/50",
  red: "border-l-red-500 bg-red-50/60",
};

export const TONE_TEXT: Record<StatusTone, string> = {
  green: "text-success",
  yellow: "text-amber-700",
  red: "text-red-600",
};

/** Small visual state-backed copy pill: red = unsuccessful, yellow = pending, green = confirmed. */
export function StatusPill({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const tone = toneForStatus(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${TONE_BADGE[tone]}`}
    >
      <span className={`size-2 rounded-full ${TONE_DOT[tone]}`} aria-hidden />
      {label ?? STATUS_LABELS_UI[status] ?? status}
    </span>
  );
}

export function money(cents: number): string {
  return formatMoney(cents);
}

export function formatDate(value: string): string {
  if (!value) return "—";
  const parsed = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function useToastMessage(): {
  message: string | null;
  tone: "ok" | "error";
  show: (text: string, tone?: "ok" | "error") => void;
} {
  const [state, setState] = useState<{ message: string | null; tone: "ok" | "error" }>({
    message: null,
    tone: "ok",
  });
  useEffect(() => {
    if (!state.message) return;
    const timer = window.setTimeout(() => setState({ message: null, tone: state.tone }), 3200);
    return () => window.clearTimeout(timer);
  }, [state]);
  const show = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    setState({ message: text, tone });
  }, []);
  return { message: state.message, tone: state.tone, show };
}

export function Toast({ message, tone }: { message: string | null; tone: "ok" | "error" }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg animate-pop ${
        tone === "error"
          ? "border-red-300 bg-red-50 text-red-800"
          : "border-success/40 bg-mint text-success"
      }`}
    >
      {message}
    </div>
  );
}

export function AdminShell({
  title,
  active,
  children,
  username,
  onSignOut,
}: {
  title: string;
  active: "dashboard" | "orders" | "products" | "accessories" | "users";
  children: ReactNode;
  username: string;
  onSignOut: () => void;
}) {
  const links: { id: typeof active; to: "/admin/dashboard" | "/admin/orders" | "/admin/products" | "/admin/accessories" | "/admin/users"; label: string }[] = [
    { id: "dashboard", to: "/admin/dashboard", label: "Dashboard" },
    { id: "orders", to: "/admin/orders", label: "Orders" },
    { id: "products", to: "/admin/products", label: "Products" },
    { id: "accessories", to: "/admin/accessories", label: "Accessories" },
    { id: "users", to: "/admin/users", label: "Users" },
  ];
  return (
    <div className="min-h-screen bg-canvas text-navy">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">O2 Go</p>
            <h1 className="text-xl font-extrabold text-navy">{title}</h1>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="rounded-full bg-sky px-3 py-1 font-semibold text-primary">
              {username}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-lg border border-border px-3 py-1.5 font-semibold text-navy hover:border-primary hover:text-primary"
            >
              Sign out
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl flex-wrap gap-1 px-4 pb-3 sm:px-6">
          {links.map((link) => (
            <Link
              key={link.id}
              to={link.to}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                active === link.id
                  ? "bg-primary text-primary-foreground"
                  : "text-navy hover:bg-sky hover:text-primary"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
