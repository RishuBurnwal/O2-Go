import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Panel } from "@/components/admin/AdminPage";
import { Toast, formatDate, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminAuditEntry } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/audit")({
  component: AdminAuditLog,
});

const ENTITY_FILTERS = [
  "all",
  "order",
  "product",
  "accessory",
  "rx_case",
  "shipment",
  "refund",
  "coupon",
  "brand",
  "lead",
  "review",
  "post",
  "faq",
  "user",
  "admin",
  "settings",
] as const;

function AdminAuditLog() {
  const [entries, setEntries] = useState<AdminAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [entity, setEntity] = useState<string>("all");
  const [selected, setSelected] = useState<AdminAuditEntry | null>(null);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const query = entity === "all" ? "" : `?entity=${encodeURIComponent(entity)}`;
      const res = await adminFetch<{ entries: AdminAuditEntry[] }>(`/api/admin/audit${query}`);
      setEntries(res.entries);
      setError("");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Could not load audit log.");
    } finally {
      setLoading(false);
    }
  }, [entity]);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = () => {
    void load()
      .then(() => show("Audit log refreshed"))
      .catch(() => show("Refresh failed", "error"));
  };

  return (
    <AdminPage title="Audit log" active="audit">
      <Toast message={message} tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold text-navy">
          Entity
          <select
            value={entity}
            onChange={(event) => setEntity(event.target.value)}
            className="h-10 rounded-lg border border-border bg-white px-3 text-sm text-navy"
          >
            {ENTITY_FILTERS.map((value) => (
              <option key={value} value={value}>
                {value === "all" ? "All entities" : value}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={refresh}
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
        <Panel title="Recorded changes" description="Every admin mutation is logged with actor, entity and before/after values">
          {loading ? (
            <p className="p-6 text-sm text-muted-foreground">Loading audit log…</p>
          ) : entries.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No audit entries recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">When</th>
                    <th className="px-4 py-2.5">Actor</th>
                    <th className="px-4 py-2.5">Action</th>
                    <th className="px-4 py-2.5">Entity</th>
                    <th className="px-4 py-2.5">IP</th>
                    <th className="px-4 py-2.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id} className="border-t border-border">
                      <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(entry.createdAt)}</td>
                      <td className="px-4 py-3 font-semibold text-navy">{entry.actor}</td>
                      <td className="px-4 py-3 font-mono text-xs text-navy">{entry.action}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {entry.entity}
                        {entry.entityId ? ` #${entry.entityId}` : ""}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{entry.ip || "—"}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelected(entry)}
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                        >
                          View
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
          aria-label={`Audit entry ${selected.id}`}
          className="fixed inset-0 z-40 grid place-items-center bg-navy/40 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelected(null);
          }}
        >
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-white p-5 shadow-xl animate-pop">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-semibold text-muted-foreground">{selected.action}</p>
                <h2 className="text-xl font-extrabold text-navy">Audit entry #{selected.id}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
              >
                Close
              </button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {selected.actor} · {selected.entity}
              {selected.entityId ? ` #${selected.entityId}` : ""} · {formatDate(selected.createdAt)}
            </p>
            <div className="mt-4 grid gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Before</p>
                <pre className="mt-1 max-h-56 overflow-auto rounded-xl bg-canvas p-3 text-xs text-navy">
                  {selected.before ? JSON.stringify(selected.before, null, 2) : "—"}
                </pre>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">After</p>
                <pre className="mt-1 max-h-56 overflow-auto rounded-xl bg-canvas p-3 text-xs text-navy">
                  {selected.after ? JSON.stringify(selected.after, null, 2) : "—"}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminPage>
  );
}
