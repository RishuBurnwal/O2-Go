import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Panel, fieldClass, labelClass } from "@/components/admin/AdminPage";
import { StatusPill, Toast, formatDate, money, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminRefund } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/refunds")({
  component: AdminRefunds,
});

const REFUND_STATUSES = ["pending", "approved", "completed", "failed"] as const;

function AdminRefunds() {
  const [refunds, setRefunds] = useState<AdminRefund[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  // Refund form
  const [orderRef, setOrderRef] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [providerRef, setProviderRef] = useState("");
  const [refundStatus, setRefundStatus] = useState("pending");

  // Bank transfer reconciliation form
  const [reconOrder, setReconOrder] = useState("");
  const [bankRef, setBankRef] = useState("");
  const [reconAmount, setReconAmount] = useState("");
  const [reconNote, setReconNote] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ refunds: AdminRefund[] }>("/api/admin/refunds");
      setRefunds(res.refunds);
      setError("");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Could not load refunds.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const recordRefund = async () => {
    if (!orderRef.trim()) {
      show("Enter an order reference or id.", "error");
      return;
    }
    const cents = amount.trim() ? Math.round(Number(amount) * 100) : 0;
    if (amount.trim() && (!Number.isFinite(cents) || cents <= 0)) {
      show("Enter a refund amount greater than zero.", "error");
      return;
    }
    setBusy(true);
    try {
      await adminFetch("/api/admin/refunds", {
        method: "POST",
        body: {
          orderId: orderRef.trim(),
          ...(cents > 0 ? { amountCents: cents } : {}),
          reason: reason.trim(),
          providerRefundId: providerRef.trim(),
          status: refundStatus,
        },
      });
      show("Refund recorded");
      setOrderRef("");
      setAmount("");
      setReason("");
      setProviderRef("");
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not record refund.", "error");
    } finally {
      setBusy(false);
    }
  };

  const updateRefundStatus = async (refund: AdminRefund, status: string) => {
    try {
      await adminFetch(`/api/admin/refunds/${refund.id}`, {
        method: "PATCH",
        body: { status },
      });
      show(`Refund #${refund.id} marked ${status}`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update refund.", "error");
    }
  };

  const reconcile = async () => {
    if (!reconOrder.trim() || !bankRef.trim()) {
      show("Enter the order reference and bank reference.", "error");
      return;
    }
    const cents = reconAmount.trim() ? Math.round(Number(reconAmount) * 100) : 0;
    if (reconAmount.trim() && (!Number.isFinite(cents) || cents <= 0)) {
      show("Enter a received amount greater than zero.", "error");
      return;
    }
    setBusy(true);
    try {
      await adminFetch("/api/admin/reconciliations", {
        method: "POST",
        body: {
          orderId: reconOrder.trim(),
          bankReference: bankRef.trim(),
          ...(cents > 0 ? { amountCents: cents } : {}),
          note: reconNote.trim(),
        },
      });
      show("Bank transfer reconciled — order marked confirmed");
      setReconOrder("");
      setBankRef("");
      setReconAmount("");
      setReconNote("");
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not record reconciliation.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminPage title="Payments & refunds" active="refunds">
      <Toast message={message} tone={tone} />

      {error && (
        <div className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Reconcile a bank transfer" description="Confirm receipt of funds and mark the order paid">
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <label className={labelClass}>
              Order reference or id
              <input value={reconOrder} onChange={(e) => setReconOrder(e.target.value)} className={fieldClass} />
            </label>
            <label className={labelClass}>
              Bank reference
              <input value={bankRef} onChange={(e) => setBankRef(e.target.value)} className={fieldClass} />
            </label>
            <label className={labelClass}>
              Amount received (USD, optional)
              <input
                type="number"
                step="0.01"
                value={reconAmount}
                onChange={(e) => setReconAmount(e.target.value)}
                placeholder="Defaults to order total"
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Note
              <input value={reconNote} onChange={(e) => setReconNote(e.target.value)} className={fieldClass} />
            </label>
          </div>
          <div className="flex justify-end border-t border-border px-4 py-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void reconcile()}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              {busy ? "Saving…" : "Mark transfer received"}
            </button>
          </div>
        </Panel>

        <Panel title="Record a refund" description="Track refunds against an order (PayPal or bank transfer)">
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <label className={labelClass}>
              Order reference or id
              <input value={orderRef} onChange={(e) => setOrderRef(e.target.value)} className={fieldClass} />
            </label>
            <label className={labelClass}>
              Amount (USD, optional)
              <input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Defaults to order total"
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Reason
              <input value={reason} onChange={(e) => setReason(e.target.value)} className={fieldClass} />
            </label>
            <label className={labelClass}>
              Provider refund id
              <input value={providerRef} onChange={(e) => setProviderRef(e.target.value)} className={fieldClass} />
            </label>
            <label className={labelClass}>
              Status
              <select value={refundStatus} onChange={(e) => setRefundStatus(e.target.value)} className={fieldClass}>
                {REFUND_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex justify-end border-t border-border px-4 py-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void recordRefund()}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              {busy ? "Saving…" : "Record refund"}
            </button>
          </div>
        </Panel>
      </div>

      <div className="mt-4">
        <Panel title="Refund history" description="Completed refunds update the order payment status">
          {loading ? (
            <p className="p-6 text-sm text-muted-foreground">Loading refunds…</p>
          ) : refunds.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No refunds recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Order</th>
                    <th className="px-4 py-2.5">Amount</th>
                    <th className="px-4 py-2.5">Reason</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Created</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {refunds.map((r) => (
                    <tr key={r.id} className="border-t border-border">
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-semibold text-navy">{r.orderReference}</p>
                        <p className="text-xs text-muted-foreground">{r.customerEmail}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums text-navy">{money(r.amountCents)}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{r.reason || "—"}</td>
                      <td className="px-4 py-3">
                        <StatusPill status={r.status} />
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {formatDate(r.createdAt)}
                        <br />
                        {r.createdBy}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end">
                          <select
                            aria-label={`Refund status for ${r.orderReference}`}
                            value={r.status}
                            onChange={(event) => void updateRefundStatus(r, event.target.value)}
                            className="h-8 rounded-lg border border-border bg-white px-2 text-xs font-semibold text-navy"
                          >
                            {REFUND_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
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
