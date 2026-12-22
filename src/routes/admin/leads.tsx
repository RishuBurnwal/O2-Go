import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Modal, confirmAction, fieldClass, labelClass } from "@/components/admin/AdminPage";
import { StatePill, Toast, formatDate, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminLead } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/leads")({
  component: AdminLeads,
});

const LEAD_STATUSES: AdminLead["status"][] = ["new", "contacted", "qualified", "follow_up", "won", "lost"];

type Filter = "all" | "new" | "open" | "won" | "lost";

function AdminLeads() {
  const [leads, setLeads] = useState<AdminLead[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<AdminLead | null>(null);
  const [draft, setDraft] = useState({ status: "new", assignee: "", nextFollowUpAt: "" });
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ leads: AdminLead[] }>("/api/admin/leads");
      setLeads(res.leads);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not load leads.", "error");
    }
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  const open = (lead: AdminLead) => {
    setSelected(lead);
    setDraft({
      status: lead.status,
      assignee: lead.assignee,
      nextFollowUpAt: lead.nextFollowUpAt ?? "",
    });
  };

  const save = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await adminFetch(`/api/admin/leads/${selected.id}`, {
        method: "PATCH",
        body: {
          status: draft.status,
          assignee: draft.assignee,
          nextFollowUpAt: draft.nextFollowUpAt || null,
        },
      });
      show(`Lead from ${selected.name} updated`);
      setSelected(null);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update lead.", "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (lead: AdminLead) => {
    if (!confirmAction(`Delete the help request from "${lead.name}"?`)) return;
    try {
      await adminFetch(`/api/admin/leads/${lead.id}`, { method: "DELETE" });
      show("Lead deleted");
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete lead.", "error");
    }
  };

  const query = search.trim().toLowerCase();
  const filtered = leads.filter((lead) => {
    if (filter === "new" && lead.status !== "new") return false;
    if (filter === "open" && !["new", "contacted", "qualified", "follow_up"].includes(lead.status)) return false;
    if (filter === "won" && lead.status !== "won") return false;
    if (filter === "lost" && lead.status !== "lost") return false;
    if (!query) return true;
    return (
      lead.name.toLowerCase().includes(query) ||
      lead.email.toLowerCase().includes(query) ||
      lead.phone.toLowerCase().includes(query) ||
      lead.topic.toLowerCase().includes(query)
    );
  });

  const counts = {
    all: leads.length,
    new: leads.filter((l) => l.status === "new").length,
    open: leads.filter((l) => ["new", "contacted", "qualified", "follow_up"].includes(l.status)).length,
    won: leads.filter((l) => l.status === "won").length,
    lost: leads.filter((l) => l.status === "lost").length,
  };

  const tabs: { id: Filter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "new", label: "New" },
    { id: "open", label: "Open" },
    { id: "won", label: "Won" },
    { id: "lost", label: "Lost" },
  ];

  return (
    <AdminPage title="Need Help leads" active="leads">
      <Toast message={message} tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${
                filter === tab.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-white text-navy hover:border-primary hover:text-primary"
              }`}
            >
              {tab.label}
              <span
                className={`rounded-full px-1.5 text-xs ${
                  filter === tab.id ? "bg-white/25" : "bg-canvas text-muted-foreground"
                }`}
              >
                {counts[tab.id]}
              </span>
            </button>
          ))}
        </div>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search name, contact, topic"
          aria-label="Search leads"
          className="h-10 w-full max-w-xs rounded-xl border border-border bg-white px-3 text-sm text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Customer</th>
                <th className="px-4 py-2.5">Topic</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Assignee</th>
                <th className="px-4 py-2.5">Received</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    {leads.length === 0
                      ? "No help requests yet. Submissions from the storefront Need Help page appear here."
                      : "No leads match this view."}
                  </td>
                </tr>
              ) : (
                filtered.map((lead) => (
                  <tr key={lead.id} className="border-t border-border align-top">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy">{lead.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {[lead.phone, lead.email].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      <p className="font-semibold text-navy">{lead.topic}</p>
                      <p className="line-clamp-2 text-xs text-muted-foreground">{lead.message}</p>
                      {lead.productSlug && (
                        <p className="mt-0.5 font-mono text-[11px] text-primary">product: {lead.productSlug}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatePill value={lead.status} />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{lead.assignee || "—"}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(lead.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => open(lead)}
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => void remove(lead)}
                          className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <Modal title={`Lead from ${selected.name}`} onClose={() => setSelected(null)} width="max-w-xl">
          <div className="mt-4 space-y-3 text-sm">
            <div className="rounded-xl bg-canvas p-3">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Contact</p>
              <p className="mt-1 font-semibold text-navy">{selected.name}</p>
              <p className="text-muted-foreground">
                {[selected.phone, selected.email].filter(Boolean).join(" · ") || "No contact provided"}
              </p>
              <p className="text-xs text-muted-foreground">Prefers {selected.contactPreference}</p>
            </div>
            <div className="rounded-xl bg-canvas p-3">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Message</p>
              <p className="mt-1 font-semibold text-navy">{selected.topic}</p>
              <p className="mt-1 whitespace-pre-wrap text-navy">{selected.message}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                From {selected.pagePath} · {selected.source}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                Status
                <select
                  value={draft.status}
                  onChange={(event) => setDraft({ ...draft, status: event.target.value })}
                  className={fieldClass}
                >
                  {LEAD_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Assign to
                <input
                  value={draft.assignee}
                  onChange={(event) => setDraft({ ...draft, assignee: event.target.value })}
                  placeholder="e.g. admin"
                  className={fieldClass}
                />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                Next follow-up
                <input
                  type="datetime-local"
                  value={draft.nextFollowUpAt}
                  onChange={(event) => setDraft({ ...draft, nextFollowUpAt: event.target.value })}
                  className={fieldClass}
                />
              </label>
            </div>
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-navy"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void save()}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              {busy ? "Saving…" : "Save lead"}
            </button>
          </div>
        </Modal>
      )}
    </AdminPage>
  );
}
