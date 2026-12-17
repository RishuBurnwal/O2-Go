import { Link, createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { useAdminAuth } from "@/components/admin/AdminAuth";
import {
  AdminShell,
  StatusPill,
  Toast,
  TONE_TEXT,
  formatDate,
  money,
  statusTone,
  useToastMessage,
} from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminOrder, AdminProduct, AdminAccessory, AdminUser } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/dashboard")({
  component: AdminDashboard,
});

type Stats = {
  orders: AdminOrder[];
  products: AdminProduct[];
  accessories: AdminAccessory[];
  users: AdminUser[];
};

function AdminDashboard() {
  const { username, signOut } = useAdminAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const [ordersRes, productsRes, accessoriesRes, usersRes] = await Promise.all([
        adminFetch<{ orders: AdminOrder[] }>("/api/admin/orders"),
        adminFetch<{ products: AdminProduct[] }>("/api/admin/products"),
        adminFetch<{ accessories: AdminAccessory[] }>("/api/admin/accessories"),
        adminFetch<{ users: AdminUser[] }>("/api/admin/users"),
      ]);
      setStats({
        orders: ordersRes.orders,
        products: productsRes.products,
        accessories: accessoriesRes.accessories,
        users: usersRes.users,
      });
      setError("");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Could not load dashboard.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = () => {
    void load()
      .then(() => show("Dashboard refreshed"))
      .catch(() => show("Refresh failed", "error"));
  };

  const orders = stats?.orders ?? [];
  const green = orders.filter((o) => statusTone(o.status) === "green").length;
  const yellow = orders.filter((o) => statusTone(o.status) === "yellow").length;
  const red = orders.filter((o) => statusTone(o.status) === "red").length;
  const revenue = orders
    .filter((o) => statusTone(o.status) === "green")
    .reduce((sum, o) => sum + o.totalCents, 0);

  const cards = [
    { label: "Total orders", value: String(orders.length), sub: `${green} confirmed · ${yellow} pending · ${red} failed` },
    { label: "Confirmed revenue", value: money(revenue), sub: "Confirmed / shipped / delivered" },
    { label: "Products", value: String(stats?.products.length ?? 0), sub: "Portable + home concentrators" },
    { label: "Accessories", value: String(stats?.accessories.length ?? 0), sub: "Compatible attachments" },
    { label: "Users", value: String(stats?.users.length ?? 0), sub: "Customer accounts" },
  ];

  return (
    <AdminShell
      title="Dashboard"
      active="dashboard"
      username={username ?? "admin"}
      onSignOut={() => void signOut()}
    >
      <Toast message={message} tone={tone} />

      {error && (
        <div className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Live snapshot from the local SQLite database.</p>
        <button
          type="button"
          onClick={refresh}
          className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
        >
          Refresh
        </button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-border bg-white p-4 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {card.label}
            </p>
            <p className="mt-2 text-2xl font-extrabold text-navy">{card.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{card.sub}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-success/40 bg-mint/60 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-success">
            <span className="size-2.5 rounded-full bg-success" /> Successful (green)
          </p>
          <p className="mt-1 text-2xl font-extrabold text-navy">{green}</p>
          <p className="mt-1 text-xs text-muted-foreground">Confirmed, shipped or delivered</p>
        </div>
        <div className="rounded-2xl border border-amber-400/60 bg-amber-50/70 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-amber-700">
            <span className="size-2.5 rounded-full bg-amber-500" /> Pending (yellow)
          </p>
          <p className="mt-1 text-2xl font-extrabold text-navy">{yellow}</p>
          <p className="mt-1 text-xs text-muted-foreground">Waiting for payment / bank transfer</p>
        </div>
        <div className="rounded-2xl border border-red-400/60 bg-red-50/70 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-red-600">
            <span className="size-2.5 rounded-full bg-red-500" /> Cancelled / error (red)
          </p>
          <p className="mt-1 text-2xl font-extrabold text-navy">{red}</p>
          <p className="mt-1 text-xs text-muted-foreground">Unsuccessful orders</p>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-border bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-base font-extrabold text-navy">Recent orders</h2>
          <Link to="/admin/orders" className="text-sm font-semibold text-primary hover:underline">
            View all orders
          </Link>
        </div>
        {orders.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No orders recorded yet. Place a checkout order to see it here.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Total</th>
                  <th className="px-4 py-2.5">Placed</th>
                </tr>
              </thead>
              <tbody>
                {orders.slice(0, 8).map((order) => (
                  <tr key={order.id} className="border-t border-border">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-navy">{order.reference}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy">{order.customerName || "—"}</p>
                      <p className="text-xs text-muted-foreground">{order.customerEmail || "—"}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill status={order.status} />
                    </td>
                    <td className={`px-4 py-3 font-semibold tabular-nums ${TONE_TEXT[statusTone(order.status)]}`}>
                      {money(order.totalCents)}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(order.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
