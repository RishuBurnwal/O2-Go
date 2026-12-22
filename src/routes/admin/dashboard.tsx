import { Link, createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Panel } from "@/components/admin/AdminPage";
import { StatusPill, Toast, money, useToastMessage } from "@/components/admin/AdminShell";
import { useAdminAuth } from "@/components/admin/AdminAuth";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminDashboardMetrics, AdminLead, AdminOrder } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/dashboard")({
  component: AdminDashboard,
});

function AdminDashboard() {
  const { can } = useAdminAuth();
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [leads, setLeads] = useState<AdminLead[]>([]);
  const [error, setError] = useState("");
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const metricsRes = await adminFetch<{ metrics: AdminDashboardMetrics }>("/api/admin/dashboard");
      setMetrics(metricsRes.metrics);
      // Secondary panels are optional: roles without their permission skip them.
      const canOrders = can("orders.view");
      const canLeads = can("leads.view");
      const [ordersRes, leadsRes] = await Promise.all([
        canOrders ? adminFetch<{ orders: AdminOrder[] }>("/api/admin/orders") : Promise.resolve({ orders: [] }),
        canLeads ? adminFetch<{ leads: AdminLead[] }>("/api/admin/leads") : Promise.resolve({ leads: [] }),
      ]);
      setOrders(ordersRes.orders);
      setLeads(leadsRes.leads ?? []);
      setError("");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Could not load dashboard.");
    }
  }, [can]);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = () => {
    void load()
      .then(() => show("Dashboard refreshed"))
      .catch(() => show("Refresh failed", "error"));
  };

  const o = metrics?.orders ?? null;
  const counts = metrics?.counts ?? {};

  const cards = [
    {
      label: "Orders",
      value: o ? String(o.total) : "—",
      sub: o ? `${o.confirmed} confirmed · ${o.pending} pending · ${o.cancelled + o.error} failed` : "Restricted",
      to: "/admin/orders" as const,
      show: Boolean(o),
    },
    {
      label: "Confirmed revenue",
      value: o ? money(o.revenueCents) : "—",
      sub: "Confirmed / shipped / delivered",
      to: "/admin/orders" as const,
      show: Boolean(o),
    },
    {
      label: "Pending prescriptions",
      value: String(counts.rxPending ?? 0),
      sub: `${counts.refundsPending ?? 0} pending refunds`,
      to: "/admin/rx" as const,
      show: can("rx.view"),
    },
    {
      label: "Products",
      value: String(counts.publishedProducts ?? 0),
      sub: `${counts.products ?? 0} total in database`,
      to: "/admin/products" as const,
      show: can("catalog.view"),
    },
    {
      label: "Need Help leads",
      value: String(counts.leads ?? 0),
      sub: `${counts.newLeads ?? 0} new to contact`,
      to: "/admin/leads" as const,
      show: can("leads.view"),
    },
    {
      label: "Customers",
      value: String(counts.users ?? 0),
      sub: "Self-registered accounts",
      to: "/admin/users" as const,
      show: can("customers.view"),
    },
  ].filter((c) => c.show);

  return (
    <AdminPage title="Dashboard" active="dashboard">
      <Toast message={message} tone={tone} />

      {error && (
        <div className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Live snapshot from the store database —{" "}
          <span className="font-semibold text-navy">{counts.publishedPosts ?? 0} published blog posts</span> ·{" "}
          <span className="font-semibold text-navy">{counts.pendingReviews ?? 0} reviews pending</span>
        </p>
        <button
          type="button"
          onClick={refresh}
          className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
        >
          Refresh
        </button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <Link
            key={card.label}
            to={card.to}
            className="rounded-2xl border border-border bg-white p-4 shadow-sm transition-colors hover:border-primary"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {card.label}
            </p>
            <p className="mt-2 text-2xl font-extrabold text-navy">{card.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{card.sub}</p>
          </Link>
        ))}
      </div>

      {o && (
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Panel title="Pipeline" description="Order state breakdown">
            <ul className="divide-y divide-border text-sm">
              {Object.entries(metrics?.byFulfillment ?? {}).map(([key, value]) => (
                <li key={key} className="flex items-center justify-between px-4 py-2.5">
                  <span className="capitalize text-muted-foreground">{key.replace(/_/g, " ")}</span>
                  <span className="font-bold tabular-nums text-navy">{value}</span>
                </li>
              ))}
              {Object.keys(metrics?.byFulfillment ?? {}).length === 0 && (
                <li className="px-4 py-3 text-muted-foreground">No fulfillment data yet.</li>
              )}
            </ul>
          </Panel>
          <Panel title="Prescription status" description="Rx verification states">
            <ul className="divide-y divide-border text-sm">
              {Object.entries(metrics?.byRxStatus ?? {}).map(([key, value]) => (
                <li key={key} className="flex items-center justify-between px-4 py-2.5">
                  <span className="capitalize text-muted-foreground">{key.replace(/_/g, " ")}</span>
                  <span className="font-bold tabular-nums text-navy">{value}</span>
                </li>
              ))}
              {Object.keys(metrics?.byRxStatus ?? {}).length === 0 && (
                <li className="px-4 py-3 text-muted-foreground">No prescription data yet.</li>
              )}
            </ul>
          </Panel>
          <Panel title="Payment status" description="Settlement breakdown">
            <ul className="divide-y divide-border text-sm">
              {Object.entries(metrics?.byPaymentStatus ?? {}).map(([key, value]) => (
                <li key={key} className="flex items-center justify-between px-4 py-2.5">
                  <span className="capitalize text-muted-foreground">{key.replace(/_/g, " ")}</span>
                  <span className="font-bold tabular-nums text-navy">{value}</span>
                </li>
              ))}
              {Object.keys(metrics?.byPaymentStatus ?? {}).length === 0 && (
                <li className="px-4 py-3 text-muted-foreground">No payment data yet.</li>
              )}
            </ul>
          </Panel>
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Panel
          title="Recent orders"
          description="Newest checkouts first"
          action={
            can("orders.view") ? (
              <Link to="/admin/orders" className="text-sm font-semibold text-primary hover:underline">
                View all
              </Link>
            ) : undefined
          }
        >
          {orders.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              No orders recorded yet. Place a checkout order to see it here.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {orders.slice(0, 6).map((order) => (
                <li key={order.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-semibold text-navy">{order.reference}</p>
                    <p className="truncate text-sm font-semibold text-navy">
                      {order.customerName || "—"}
                      <span className="ml-1 font-normal text-muted-foreground">{order.customerEmail}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <StatusPill status={order.status} />
                    <span className="text-sm font-bold tabular-nums text-navy">{money(order.totalCents)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Latest Need Help requests"
          description="Leads from the storefront form"
          action={
            can("leads.view") ? (
              <Link to="/admin/leads" className="text-sm font-semibold text-primary hover:underline">
                View all
              </Link>
            ) : undefined
          }
        >
          {leads.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              No help requests yet. Customer submissions from the storefront appear here.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {leads.slice(0, 6).map((lead) => (
                <li key={lead.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-navy">{lead.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {lead.topic} · {lead.phone || lead.email}
                    </p>
                  </div>
                  <StatusPill status={lead.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </AdminPage>
  );
}
