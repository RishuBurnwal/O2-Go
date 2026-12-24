import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";

import { AdminPage } from "@/components/admin/AdminPage";
import {
  STATUS_LABELS_UI,
  StatusPill,
  TONE_DOT,
  TONE_ROW,
  TONE_TEXT,
  Toast,
  formatDate,
  money,
  statusTone,
  useToastMessage,
} from "@/components/admin/AdminShell";
import { useAdminAuth } from "@/components/admin/AdminAuth";
import { adminFetch, getAdminToken, AdminApiError } from "@/lib/admin-client";
import { ORDER_STATUSES, type AdminOrder } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/orders")({
  component: AdminOrders,
});

type Filter = "all" | "confirmed" | "pending" | "failed";

const FILTER_TABS: { id: Filter; label: string }[] = [
  { id: "all", label: "All orders" },
  { id: "confirmed", label: "Confirmed" },
  { id: "pending", label: "Pending" },
  { id: "failed", label: "Failed / cancelled" },
];

function matchesFilter(order: AdminOrder, filter: Filter): boolean {
  if (filter === "all") return true;
  const tone = statusTone(order.status);
  if (filter === "confirmed") return tone === "green";
  if (filter === "pending") return tone === "yellow";
  return tone === "red";
}

function AdminOrders() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<AdminOrder | null>(null);
  const [updating, setUpdating] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const { can } = useAdminAuth();
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ orders: AdminOrder[] }>("/api/admin/orders");
      setOrders(res.orders);
      setError("");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Could not load orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (!matchesFilter(order, filter)) return false;
      if (!query) return true;
      return (
        order.reference.toLowerCase().includes(query) ||
        order.customerName.toLowerCase().includes(query) ||
        order.customerEmail.toLowerCase().includes(query)
      );
    });
  }, [orders, filter, search]);

  const counts = useMemo(
    () => ({
      all: orders.length,
      confirmed: orders.filter((o) => statusTone(o.status) === "green").length,
      pending: orders.filter((o) => statusTone(o.status) === "yellow").length,
      failed: orders.filter((o) => statusTone(o.status) === "red").length,
    }),
    [orders],
  );

  const changeStatus = async (order: AdminOrder, status: string) => {
    setUpdating(order.id);
    try {
      const res = await adminFetch<{ order: AdminOrder }>(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        body: { status },
      });
      setOrders((current) => current.map((o) => (o.id === order.id ? res.order : o)));
      if (selected?.id === order.id) setSelected(res.order);
      show(`${order.reference} updated to ${STATUS_LABELS_UI[status] ?? status}`);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update status.", "error");
    } finally {
      setUpdating(null);
    }
  };

  const saveNote = async () => {
    if (!selected) return;
    try {
      const res = await adminFetch<{ order: AdminOrder }>(`/api/admin/orders/${selected.id}`, {
        method: "PATCH",
        body: { notes: noteDraft },
      });
      setOrders((current) => current.map((o) => (o.id === selected.id ? res.order : o)));
      setSelected(res.order);
      show("Note saved");
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save note.", "error");
    }
  };

  const changeFulfillment = async (order: AdminOrder, fulfillmentStatus: string) => {
    setUpdating(order.id);
    try {
      const res = await adminFetch<{ order: AdminOrder }>(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        body: { fulfillmentStatus },
      });
      setOrders((current) => current.map((o) => (o.id === order.id ? res.order : o)));
      if (selected?.id === order.id) setSelected(res.order);
      show(`${order.reference} fulfillment → ${fulfillmentStatus}`);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update fulfillment.", "error");
    } finally {
      setUpdating(null);
    }
  };

  const changeRxStatus = async (order: AdminOrder, rxStatus: string) => {
    setUpdating(order.id);
    try {
      const res = await adminFetch<{ order: AdminOrder }>(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        body: { rxStatus },
      });
      setOrders((current) => current.map((o) => (o.id === order.id ? res.order : o)));
      if (selected?.id === order.id) setSelected(res.order);
      show(`${order.reference} prescription → ${rxStatus.replace(/_/g, " ")}`);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update prescription status.", "error");
    } finally {
      setUpdating(null);
    }
  };

  const removeOrder = async (order: AdminOrder) => {
    try {
      await adminFetch(`/api/admin/orders/${order.id}`, { method: "DELETE" });
      setOrders((current) => current.filter((o) => o.id !== order.id));
      if (selected?.id === order.id) setSelected(null);
      show(`${order.reference} deleted`);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete order.", "error");
    }
  };

  const openDetail = (order: AdminOrder) => {
    setSelected(order);
    setNoteDraft(order.notes);
  };

  const exportCsv = async () => {
    try {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("status", filter);
      if (search.trim()) params.set("q", search.trim());
      const qs = params.toString();
      const token = getAdminToken();
      const res = await fetch(`/api/admin/orders/export${qs ? `?${qs}` : ""}`, {
        credentials: "same-origin",
        headers: token ? { "x-admin-token": token } : {},
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `o2go-orders-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      show("Orders exported as CSV");
    } catch {
      show("Could not export orders.", "error");
    }
  };

  return (
    <AdminPage title="Orders" active="orders">
      <Toast message={message} tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTER_TABS.map((tab) => {
            const isActive = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-white text-navy hover:border-primary hover:text-primary"
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 text-xs ${
                    isActive ? "bg-white/25" : "bg-canvas text-muted-foreground"
                  }`}
                >
                  {counts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search order, name, email"
          aria-label="Search orders"
          className="h-10 w-full max-w-xs rounded-xl border border-border bg-white px-3 text-sm text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </div>

      {can("orders.export") && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => void exportCsv()}
            className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
          >
            Export CSV
          </button>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-semibold text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className={`size-2.5 rounded-full ${TONE_DOT.green}`} /> Green = confirmed / successful
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className={`size-2.5 rounded-full ${TONE_DOT.yellow}`} /> Yellow = pending
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className={`size-2.5 rounded-full ${TONE_DOT.red}`} /> Red = cancelled / error
        </span>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        {loading ? (
          <p className="p-6 text-sm text-muted-foreground">Loading orders…</p>
        ) : filtered.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">
            {orders.length === 0
              ? "No orders yet. Place a test order from checkout to see it here."
              : "No orders match this filter."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Payment</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Total</th>
                  <th className="px-4 py-2.5">Placed</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => {
                  const toneName = statusTone(order.status);
                  return (
                    <tr
                      key={order.id}
                      className={`border-t border-l-4 border-border ${TONE_ROW[toneName]}`}
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => openDetail(order)}
                          className="font-mono text-xs font-semibold text-primary hover:underline"
                        >
                          {order.reference}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-navy">{order.customerName || "—"}</p>
                        <p className="text-xs text-muted-foreground">{order.customerEmail || "—"}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold capitalize text-navy">
                          {order.paymentMethod.replace(/-/g, " ") || "—"}
                        </p>
                        <p className="text-xs text-muted-foreground">{order.paymentStatus || "—"}</p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill status={order.status} />
                      </td>
                      <td className={`px-4 py-3 font-semibold tabular-nums ${TONE_TEXT[toneName]}`}>
                        {money(order.totalCents)}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {formatDate(order.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <select
                            aria-label={`Status for ${order.reference}`}
                            value={order.status}
                            disabled={updating === order.id}
                            onChange={(event) => void changeStatus(order, event.target.value)}
                            className="h-8 rounded-lg border border-border bg-white px-2 text-xs font-semibold text-navy"
                          >
                            {ORDER_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {STATUS_LABELS_UI[status]}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => openDetail(order)}
                            className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                          >
                            View
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Order ${selected.reference}`}
          className="fixed inset-0 z-40 grid place-items-center bg-navy/40 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelected(null);
          }}
        >
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-white p-5 shadow-xl animate-pop">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-semibold text-muted-foreground">
                  {selected.reference}
                </p>
                <h2 className="text-xl font-extrabold text-navy">Order details</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
              >
                Close
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <StatusPill status={selected.status} />
              <span className="text-sm text-muted-foreground">
                {formatDate(selected.createdAt)}
              </span>
            </div>

            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-canvas p-3">
                <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Customer</dt>
                <dd className="mt-1 text-sm font-semibold text-navy">{selected.customerName || "—"}</dd>
                <dd className="text-xs text-muted-foreground">{selected.customerEmail || "—"}</dd>
                <dd className="text-xs text-muted-foreground">{selected.customerPhone || "—"}</dd>
              </div>
              <div className="rounded-xl bg-canvas p-3">
                <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Shipping</dt>
                <dd className="mt-1 text-sm text-navy">
                  {selected.shippingAddress.line1 || "—"}
                  {selected.shippingAddress.line2 ? `, ${selected.shippingAddress.line2}` : ""}
                  <br />
                  {[selected.shippingAddress.city, selected.shippingAddress.state, selected.shippingAddress.zip]
                    .filter(Boolean)
                    .join(", ")}
                </dd>
              </div>
              <div className="rounded-xl bg-canvas p-3">
                <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Payment</dt>
                <dd className="mt-1 text-sm font-semibold capitalize text-navy">
                  {selected.paymentMethod.replace(/-/g, " ") || "—"}
                </dd>
                <dd className="text-xs text-muted-foreground">
                  {selected.paymentStatus || "—"}
                  {selected.paymentOrderId ? ` · ${selected.paymentOrderId}` : ""}
                </dd>
              </div>
              <div className="rounded-xl bg-canvas p-3">
                <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Totals</dt>
                <dd className="mt-1 text-sm text-navy">
                  Subtotal {money(selected.subtotalCents)}
                  {(selected.discountCents ?? 0) > 0 && (
                    <>
                      <br />
                      Discount −{money(selected.discountCents ?? 0)}
                      {selected.couponCode ? ` (${selected.couponCode})` : ""}
                    </>
                  )}
                  <br />
                  Shipping {money(selected.shippingCents)}
                  <br />
                  <span className="font-bold">Total {money(selected.totalCents)}</span>
                </dd>
              </div>
              <div className="rounded-xl bg-canvas p-3">
                <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Fulfillment</dt>
                <dd className="mt-1">
                  <select
                    aria-label="Fulfillment status"
                    value={selected.fulfillmentStatus ?? "unfulfilled"}
                    onChange={(event) => void changeFulfillment(selected, event.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-white px-2 text-sm font-semibold text-navy"
                  >
                    {["unfulfilled", "processing", "shipped", "delivered", "returned", "cancelled"].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </dd>
              </div>
              <div className="rounded-xl bg-canvas p-3">
                <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Prescription</dt>
                <dd className="mt-1">
                  <select
                    aria-label="Prescription status"
                    value={selected.rxStatus ?? "pending"}
                    onChange={(event) => void changeRxStatus(selected, event.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-white px-2 text-sm font-semibold text-navy"
                  >
                    {[
                      "not_required",
                      "pending",
                      "approved",
                      "rejected",
                      "needs_clarification",
                      "expired",
                      "revoked",
                    ].map((s) => (
                      <option key={s} value={s}>
                        {s.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                </dd>
              </div>
            </dl>

            <div className="mt-4 overflow-hidden rounded-xl border border-border">
              <table className="w-full text-left text-sm">
                <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2">Qty</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.items.map((item) => (
                    <tr key={item.id} className="border-t border-border">
                      <td className="px-3 py-2">
                        <p className="font-semibold text-navy">{item.name}</p>
                        <p className="text-xs capitalize text-muted-foreground">
                          {item.kind}
                          {item.ref ? ` · ${item.ref}` : ""}
                        </p>
                      </td>
                      <td className="px-3 py-2 tabular-nums">{item.qty}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {money(item.lineTotalCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4">
              <label htmlFor="admin-order-note" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Admin note
              </label>
              <textarea
                id="admin-order-note"
                value={noteDraft}
                onChange={(event) => setNoteDraft(event.target.value)}
                rows={3}
                className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                placeholder="Internal notes for this order"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void saveNote()}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  Save note
                </button>
                <button
                  type="button"
                  onClick={() => void removeOrder(selected)}
                  className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
                >
                  Delete order
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminPage>
  );
}
