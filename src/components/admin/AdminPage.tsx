import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";

import { useAdminAuth } from "@/components/admin/AdminAuth";
import { AdminShell as Shell } from "@/components/admin/AdminShell";

export type AdminPageSection =
  | "dashboard"
  | "orders"
  | "rx"
  | "shipments"
  | "refunds"
  | "products"
  | "accessories"
  | "posts"
  | "brands"
  | "faqs"
  | "reviews"
  | "coupons"
  | "leads"
  | "users"
  | "team"
  | "ai"
  | "settings"
  | "audit"
  | "profile";

/**
 * Authenticated page shell for a routed page: wraps AdminShell with the
 * signed-in operator and sign-out action so pages stay focused on content.
 */
export function AdminPage({
  title,
  active,
  children,
}: {
  title: string;
  active: AdminPageSection;
  children: ReactNode;
}) {
  const { username, signOut } = useAdminAuth();
  return (
    <Shell title={title} active={active} username={username ?? "admin"} onSignOut={() => void signOut()}>
      {children}
    </Shell>
  );
}

/** Simple centered modal used for create/edit forms. */
export function Modal({
  title,
  onClose,
  children,
  width = "max-w-2xl",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: string;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-40 grid place-items-center bg-navy/40 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={`max-h-[90vh] w-full ${width} overflow-y-auto rounded-2xl border border-border bg-white p-5 shadow-xl animate-pop`}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-navy">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
          >
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Standard empty-state block for tables. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="p-6 text-sm text-muted-foreground">{children}</p>;
}

/** Accessible toggle switch. */
export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50 ${
        checked ? "border-success bg-success" : "border-border bg-canvas"
      }`}
    >
      <span
        className={`inline-block size-4 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-[22px]" : "translate-x-[3px]"
        }`}
      />
    </button>
  );
}

export function AdminLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="font-semibold text-primary hover:underline">
      {children}
    </Link>
  );
}

/** Card header with title + optional action. */
export function Panel({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-base font-extrabold text-navy">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Number/text field helpers for quick forms. */
export const fieldClass =
  "mt-1 h-10 w-full rounded-lg border border-border bg-white px-3 text-sm font-normal text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

export const areaClass =
  "mt-1 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm font-normal text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

export const labelClass = "block text-sm font-semibold text-navy";

/** Confirm-then-run helper that works in browsers without window prompt. */
export function confirmAction(message: string): boolean {
  return typeof window === "undefined" ? false : window.confirm(message);
}

export function useToggle(initial = false) {
  const [value, setValue] = useState(initial);
  return [value, setValue] as const;
}
