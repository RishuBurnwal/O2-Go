import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  BarChart3,
  BookOpen,
  Bot,
  Box,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Cog,
  CreditCard,
  FileText,
  Gift,
  HelpCircle,
  Inbox,
  LogOut,
  Menu,
  Package,
  ScrollText,
  ShieldCheck,
  ShoppingBag,
  Star,
  Stethoscope,
  Tags,
  Truck,
  Users,
  X,
} from "lucide-react";

import { useAdminAuth } from "@/components/admin/AdminAuth";
import { adminFetch } from "@/lib/admin-client";
import {
  STATUS_LABELS,
  TONE_CLASS,
  TONE_DOT,
  money as formatMoney,
  statusTone as toneForStatus,
  type AdminPermission,
  type StatusTone,
} from "@/lib/admin-types";

export type { StatusTone };
export { statusTone, TONE_DOT } from "@/lib/admin-types";

export const STATUS_LABELS_UI: Record<string, string> = {
  ...STATUS_LABELS,
  draft: "Draft",
  published: "Published",
  archived: "Archived",
  active: "Active",
  disabled: "Disabled",
  suspended: "Suspended",
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  follow_up: "Follow up",
  won: "Won",
  lost: "Lost",
};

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

/** Status pill with content-specific tone mapping (posts, leads, accounts). */
export function StatePill({ value, label }: { value: string; label?: string }) {
  const good = ["published", "active", "won", "qualified", "contacted"].includes(value);
  const bad = ["archived", "disabled", "suspended", "lost", "hidden"].includes(value);
  const tone: StatusTone = good ? "green" : bad ? "red" : "yellow";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${TONE_BADGE[tone]}`}
    >
      <span className={`size-2 rounded-full ${TONE_DOT[tone]}`} aria-hidden />
      {label ?? STATUS_LABELS_UI[value] ?? value}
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
      className={`fixed bottom-5 right-5 z-[70] max-w-sm rounded-xl border px-4 py-3 text-sm font-semibold shadow-xl animate-pop ${
        tone === "error"
          ? "border-red-300 bg-red-50 text-red-800"
          : "border-success/40 bg-mint text-success"
      }`}
    >
      {message}
    </div>
  );
}

export type AdminSection =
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

type NavItem = {
  id: AdminSection;
  to: string;
  label: string;
  icon: typeof BarChart3;
  /** Permission required to see the entry. Omitted = visible to every signed-in admin. */
  permission?: AdminPermission;
};

type NavGroup = { label: string; items: NavItem[] };

const NAV: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { id: "dashboard", to: "/admin/dashboard", label: "Dashboard", icon: BarChart3, permission: "dashboard.view" },
      { id: "orders", to: "/admin/orders", label: "Orders", icon: ClipboardList, permission: "orders.view" },
      { id: "rx", to: "/admin/rx", label: "Rx review", icon: Stethoscope, permission: "rx.view" },
      { id: "shipments", to: "/admin/shipments", label: "Fulfillment", icon: Truck, permission: "fulfillment.view" },
      { id: "refunds", to: "/admin/refunds", label: "Payments & refunds", icon: CreditCard, permission: "finance.view" },
      { id: "leads", to: "/admin/leads", label: "Need Help leads", icon: Inbox, permission: "leads.view" },
    ],
  },
  {
    label: "Catalog",
    items: [
      { id: "products", to: "/admin/products", label: "Products", icon: Package, permission: "catalog.view" },
      { id: "accessories", to: "/admin/accessories", label: "Accessories", icon: Box, permission: "accessories.view" },
      { id: "brands", to: "/admin/brands", label: "Brands", icon: Tags, permission: "brands.view" },
      { id: "coupons", to: "/admin/coupons", label: "Coupons", icon: Gift, permission: "coupons.view" },
    ],
  },
  {
    label: "Content",
    items: [
      { id: "posts", to: "/admin/posts", label: "Blog posts", icon: FileText, permission: "content.view" },
      { id: "faqs", to: "/admin/faqs", label: "FAQs", icon: CircleHelp, permission: "content.view" },
      { id: "reviews", to: "/admin/reviews", label: "Reviews", icon: Star, permission: "reviews.view" },
    ],
  },
  {
    label: "People",
    items: [
      { id: "users", to: "/admin/users", label: "Customers", icon: Users, permission: "customers.view" },
      { id: "team", to: "/admin/team", label: "Admin team", icon: ShieldCheck },
    ],
  },
  {
    label: "System",
    items: [
      { id: "ai", to: "/admin/ai", label: "AI Chatbot", icon: Bot, permission: "settings.view" },
      { id: "settings", to: "/admin/settings", label: "Store settings", icon: Cog, permission: "settings.view" },
      { id: "audit", to: "/admin/audit", label: "Audit log", icon: ScrollText, permission: "audit.view" },
      { id: "profile", to: "/admin/profile", label: "My account", icon: BookOpen },
    ],
  },
];

const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  admin: "Administrator",
  catalog: "Catalog",
  support: "Support",
  finance: "Finance",
  rx_reviewer: "Rx reviewer",
  fulfillment: "Fulfillment",
  analytics: "Analytics",
};

export function AdminShell({
  title,
  active,
  children,
  username,
  onSignOut,
}: {
  title: string;
  active: AdminSection;
  children: ReactNode;
  username: string;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [handoffCount, setHandoffCount] = useState(0);
  const { role, permissions, can } = useAdminAuth();

  useEffect(() => {
    setOpen(false);
  }, [active]);

  // Global "agent needed" notification: poll pending AI chat handoffs.
  useEffect(() => {
    if (!can("settings.view")) return undefined;
    let cancelled = false;
    const poll = () => {
      adminFetch<{ chats: unknown[] }>("/api/admin/ai-chats?status=handoff_requested")
        .then((res) => {
          if (!cancelled) setHandoffCount(Array.isArray(res.chats) ? res.chats.length : 0);
        })
        .catch(() => {
          /* ignore */
        });
    };
    poll();
    const timer = window.setInterval(poll, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [can]);

  const visibleGroups = NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.permission || can(item.permission)),
  })).filter((group) => group.items.length > 0);

  const firstAllowed = (visibleGroups[0]?.items[0]?.to ?? "/admin/profile") as "/admin/dashboard";

  const sidebar = (
    <div className="flex h-full flex-col bg-navy text-white">
      <div className="flex items-center justify-between px-5 py-5">
        <Link to={firstAllowed} className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-sm font-black text-white">
            O2
          </span>
          <span>
            <span className="block text-sm font-extrabold leading-tight">O2 Go</span>
            <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-white/50">
              Admin panel
            </span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close navigation"
          className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="size-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        {visibleGroups.length === 0 ? (
          <p className="px-3 py-4 text-xs text-white/60">
            Your role has no assigned permissions yet. Ask the owner to grant access.
          </p>
        ) : (
          visibleGroups.map((group) => (
          <div key={group.label} className="mt-4 first:mt-1">
            <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-white/40">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <li key={item.id}>
                    <Link
                      to={item.to}
                      aria-current={isActive ? "page" : undefined}
                      className={`group flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                        isActive
                          ? "bg-primary text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]"
                          : "text-white/70 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <Icon className={`size-4 ${isActive ? "text-white" : "text-white/50 group-hover:text-white"}`} />
                      <span className="flex-1">{item.label}</span>
                      {item.id === "ai" && handoffCount > 0 && (
                        <span
                          title="Customers waiting for an agent"
                          className="inline-flex min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white"
                        >
                          {handoffCount}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
          ))
        )}
      </nav>

      <div className="border-t border-white/10 px-4 py-4">
        <p className="text-xs text-white/50">Signed in as</p>
        <p className="truncate text-sm font-bold">{username}</p>
        {role && (
          <p className="mt-0.5 truncate text-[11px] font-semibold uppercase tracking-wide text-white/45">
            {ROLE_LABELS[role] ?? role}
            {permissions.length > 0 && !permissions.includes("*") ? ` · ${permissions.length} permissions` : ""}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-foreground">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>

      {/* Mobile drawer */}
      {open && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation"
        >
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-navy/50"
          />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl">{sidebar}</div>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-border bg-white/90 backdrop-blur">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label="Open navigation"
                className="rounded-lg border border-border p-2 text-navy hover:border-primary hover:text-primary lg:hidden"
              >
                <Menu className="size-5" />
              </button>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
                  O2 Go Admin
                </p>
                <h1 className="truncate text-xl font-extrabold text-navy">{title}</h1>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                to="/"
                className="hidden rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-navy hover:border-primary hover:text-primary sm:inline-flex"
              >
                View store
              </Link>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky px-3 py-1 text-sm font-semibold text-primary">
                <ChevronDown className="size-3.5" aria-hidden />
                {username}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
              >
                <LogOut className="size-4" aria-hidden />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}

// Re-export icons that pages commonly need next to the shell.
export { HelpCircle, ShoppingBag };
