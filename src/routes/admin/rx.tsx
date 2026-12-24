import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Panel } from "@/components/admin/AdminPage";
import { StatusPill, Toast, formatDate, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminRxCase } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/rx")({
  component: AdminRxQueue,
});

const STATUS_TABS: { id: string; label: string }[] = [
  { id: "all", label: "All cases" },
  { id: "pending", label: "Pending review" },
  { id: "approved", label: "Approved" },
  { id: "needs_clarification", label: "Needs clarification" },
  { id: "rejected", label: "Rejected" },
];

const RX_LABELS: Record<string, string> = {
  pending: "Pending review",
  approved: "Approved",
  rejected: "Rejected",
  needs_clarification: "Needs clarification",
  expired: "Expired",
  revoked: "Revoked",
  not_required: "Not required",
};

export function rxLabel(status: string): string {
  return RX_LABELS[status] ?? status;
}

function AdminRxQueue() {
  const [cases, setCases] = useState<AdminRxCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<AdminRxCase | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ cases: AdminRxCase[] }>(
        `/api/admin/rx${filter === "all" ? "" : `?status=${encodeURIComponent(filter)}`}`,
      );
      setCases(res.cases);
      setError("");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Could not load prescription cases.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (status: "approved" | "rejected" | "needs_clarification") => {
    if (!selected) return;
    if (status !== "approved" && reason.trim() === "") {
      show("Add a reason for this decision.", "error");
      return;
    }
    setBusy(true);
    try {
      const res = await adminFetch<{ ok: boolean; case: AdminRxCase }>(`/api/admin/rx/${selected.id}`, {
        method: "POST",
        body: { status, reason: reason.trim() },
      });
      show(`Case #${selected.id} marked ${rxLabel(status)}`);
      setSelected(res.case);
      setReason("");
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save decision.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminPage title="Prescription review" active="rx">
      <Toast message={message} tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((tab) => {
            const isActive = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-white text-navy hover:border-primary hover:text-primary"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      <div className="mt-4">
        <Panel
          title="Prescription verification queue"
          description="Prescription-required orders wait here until a reviewer approves them."
        >
          {loading ? (
            <p className="p-6 text-sm text-muted-foreground">Loading prescription cases…</p>
          ) : cases.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No prescription cases match this filter.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Case</th>
                    <th className="px-4 py-2.5">Order</th>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Reviewer</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {cases.map((c) => (
                    <tr key={c.id} className="border-t border-border">
                      <td className="px-4 py-3 font-semibold text-navy">#{c.id}</td>
                      <td className="px-4 py-3 font-mono text-xs text-navy">{c.orderReference}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-navy">{c.customerName || "—"}</p>
                        <p className="text-xs text-muted-foreground">{c.customerEmail}</p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill status={c.status} label={rxLabel(c.status)} />
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{c.reviewer || "—"}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(c);
                            setReason("");
                          }}
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Prescription case ${selected.id}`}
          className="fixed inset-0 z-40 grid place-items-center bg-navy/40 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelected(null);
          }}
        >
          <div className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-white p-5 shadow-xl animate-pop">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-semibold text-muted-foreground">
                  {selected.orderReference}
                </p>
                <h2 className="text-xl font-extrabold text-navy">Prescription case #{selected.id}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
              >
                Close
              </button>
            </div>

            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-canvas p-3">
                <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Customer</dt>
                <dd className="mt-1 text-sm font-semibold text-navy">{selected.customerName || "—"}</dd>
                <dd className="text-xs text-muted-foreground">{selected.customerEmail || "—"}</dd>
              </div>
              <div className="rounded-xl bg-canvas p-3">
                <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Status</dt>
                <dd className="mt-1">
                  <StatusPill status={selected.status} label={rxLabel(selected.status)} />
                </dd>
                <dd className="mt-1 text-xs text-muted-foreground">
                  Submitted {selected.submittedAt ? formatDate(selected.submittedAt) : "—"}
                </dd>
              </div>
            </dl>

            <div className="mt-4 rounded-xl border border-border p-3">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Documents</p>
              {selected.documents.length === 0 ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  No document uploaded at checkout. Ask the customer to email their prescription.
                </p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm text-navy">
                  {selected.documents.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-3">
                      <span className="truncate font-semibold">{doc.originalName || `Document #${doc.id}`}</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                        {doc.hasFile && (
                          <a
                            href={`/api/admin/rx-document/${doc.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-primary hover:underline"
                          >
                            Download
                          </a>
                        )}
                        scan: {doc.scanStatus}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {selected.decisionReason && (
              <p className="mt-3 rounded-xl bg-canvas p-3 text-sm text-navy">
                <span className="font-semibold">Previous decision note:</span> {selected.decisionReason}
              </p>
            )}

            <label htmlFor="rx-reason" className="mt-4 block text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Decision note (required unless approving)
            </label>
            <textarea
              id="rx-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              placeholder="Reason for rejection or clarification request"
            />

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void decide("needs_clarification")}
                className="rounded-lg border border-amber-400 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-60"
              >
                Needs clarification
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void decide("rejected")}
                className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void decide("approved")}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                {busy ? "Saving…" : "Approve"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminPage>
  );
}
