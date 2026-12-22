import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Panel, fieldClass, labelClass } from "@/components/admin/AdminPage";
import { StatusPill, Toast, formatDate, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminShipment } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/shipments")({
  component: AdminShipments,
});

const SHIPMENT_STATUSES = ["pending", "shipped", "delivered", "returned"] as const;

export function shipmentLabel(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function AdminShipments() {
  const [shipments, setShipments] = useState<AdminShipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [orderRef, setOrderRef] = useState("");
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [status, setStatus] = useState<string>("shipped");
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ shipments: AdminShipment[] }>("/api/admin/shipments");
      setShipments(res.shipments);
      setError("");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Could not load shipments.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    if (!orderRef.trim()) {
      show("Enter an order reference or id.", "error");
      return;
    }
    setBusy(true);
    try {
      await adminFetch<{ ok: boolean; shipment: AdminShipment }>("/api/admin/shipments", {
        method: "POST",
        body: { orderId: orderRef.trim(), carrier: carrier.trim(), trackingNumber: tracking.trim(), status },
      });
      show("Shipment saved");
      setOrderRef("");
      setCarrier("");
      setTracking("");
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save shipment.", "error");
    } finally {
      setBusy(false);
    }
  };

  const updateStatus = async (shipment: AdminShipment, next: string) => {
    try {
      await adminFetch<{ ok: boolean; shipment: AdminShipment }>(`/api/admin/shipments/${shipment.id}`, {
        method: "PATCH",
        body: { status: next },
      });
      show(`Shipment #${shipment.id} marked ${shipmentLabel(next)}`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update shipment.", "error");
    }
  };

  const remove = async (shipment: AdminShipment) => {
    try {
      await adminFetch(`/api/admin/shipments/${shipment.id}`, { method: "DELETE" });
      show(`Shipment #${shipment.id} deleted`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete shipment.", "error");
    }
  };

  return (
    <AdminPage title="Fulfillment" active="shipments">
      <Toast message={message} tone={tone} />

      {error && (
        <div className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      <Panel title="Record a shipment" description="Attach a carrier and tracking number to an order">
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className={labelClass}>
            Order reference or id
            <input
              value={orderRef}
              onChange={(event) => setOrderRef(event.target.value)}
              placeholder="O2G-261220-ABC123"
              className={fieldClass}
            />
          </label>
          <label className={labelClass}>
            Carrier
            <input value={carrier} onChange={(event) => setCarrier(event.target.value)} className={fieldClass} />
          </label>
          <label className={labelClass}>
            Tracking number
            <input value={tracking} onChange={(event) => setTracking(event.target.value)} className={fieldClass} />
          </label>
          <label className={labelClass}>
            Status
            <select value={status} onChange={(event) => setStatus(event.target.value)} className={fieldClass}>
              {SHIPMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {shipmentLabel(s)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex justify-end border-t border-border px-4 py-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void create()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {busy ? "Saving…" : "Save shipment"}
          </button>
        </div>
      </Panel>

      <div className="mt-4">
        <Panel title="Shipments" description="Tracking records and their delivery state">
          {loading ? (
            <p className="p-6 text-sm text-muted-foreground">Loading shipments…</p>
          ) : shipments.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No shipments recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Order</th>
                    <th className="px-4 py-2.5">Carrier / tracking</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Shipped</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shipments.map((s) => (
                    <tr key={s.id} className="border-t border-border">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-navy">{s.orderReference}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-navy">{s.carrier || "—"}</p>
                        <p className="text-xs text-muted-foreground">{s.trackingNumber || "No tracking"}</p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill status={s.status} label={shipmentLabel(s.status)} />
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {s.shippedAt ? formatDate(s.shippedAt) : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <select
                            aria-label={`Shipment status for ${s.orderReference}`}
                            value={s.status}
                            onChange={(event) => void updateStatus(s, event.target.value)}
                            className="h-8 rounded-lg border border-border bg-white px-2 text-xs font-semibold text-navy"
                          >
                            {SHIPMENT_STATUSES.map((v) => (
                              <option key={v} value={v}>
                                {shipmentLabel(v)}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => void remove(s)}
                            className="rounded-lg border border-red-300 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </AdminPage>
  );
}
