import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Modal, Toggle, confirmAction, fieldClass, labelClass } from "@/components/admin/AdminPage";
import { StatePill, Toast, formatDate, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminAccount, AdminRole } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/team")({
  component: AdminTeam,
});

const ROLE_INFO: Record<AdminRole, string> = {
  owner: "Full access, manages admin accounts and settings",
  admin: "Full store operations",
  catalog: "Products, accessories, brands, coupons",
  support: "Customers, leads and order updates",
  finance: "Orders, payouts and refunds",
  rx_reviewer: "Prescription review queue",
  fulfillment: "Packing and shipping",
  analytics: "Read-only reporting",
};

type Draft = {
  username: string;
  password: string;
  role: AdminRole;
  isActive: boolean;
};

function AdminTeam() {
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [me, setMe] = useState("");
  const [roles, setRoles] = useState<AdminRole[]>(Object.keys(ROLE_INFO) as AdminRole[]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ admins: AdminAccount[]; roles: AdminRole[]; me: string }>("/api/admin/team");
      setAdmins(res.admins);
      setMe(res.me);
      if (res.roles?.length) setRoles(res.roles);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not load admin team.", "error");
    }
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  const isOwner = admins.find((a) => a.username === me)?.role === "owner";

  const openNew = () => {
    setEditing({ username: "", password: "", role: "support", isActive: true });
    setIsNew(true);
  };

  const openEdit = (admin: AdminAccount) => {
    setEditing({ username: admin.username, password: "", role: admin.role, isActive: admin.isActive });
    setIsNew(false);
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      if (isNew) {
        await adminFetch("/api/admin/team", { method: "POST", body: editing });
        show(`Admin ${editing.username} created`);
      } else {
        const body: Partial<Draft> = { role: editing.role, isActive: editing.isActive };
        if (editing.password) body.password = editing.password;
        await adminFetch(`/api/admin/team/${encodeURIComponent(editing.username)}`, {
          method: "PATCH",
          body,
        });
        show(`Admin ${editing.username} saved`);
      }
      setEditing(null);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save admin.", "error");
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (admin: AdminAccount) => {
    try {
      await adminFetch(`/api/admin/team/${encodeURIComponent(admin.username)}`, {
        method: "PATCH",
        body: { isActive: !admin.isActive },
      });
      show(`${admin.username} is now ${admin.isActive ? "disabled" : "active"}`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update admin.", "error");
    }
  };

  const remove = async (admin: AdminAccount) => {
    if (!confirmAction(`Delete admin account "${admin.username}"? Their sessions end immediately.`)) return;
    try {
      await adminFetch(`/api/admin/team/${encodeURIComponent(admin.username)}`, { method: "DELETE" });
      show(`Admin ${admin.username} deleted`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete admin.", "error");
    }
  };

  return (
    <AdminPage title="Admin team" active="team">
      <Toast message={message} tone={tone} />

      <div className="rounded-xl border border-amber-300 bg-amber-50/70 px-4 py-3 text-sm text-navy">
        These are the accounts that can sign in to <strong>/admin</strong>. They are separate from{" "}
        <strong>customers</strong>, who register on the storefront. Only an <strong>owner</strong> can create,
        disable or delete admin accounts.
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {admins.length} admin account{admins.length === 1 ? "" : "s"} ·{" "}
          {admins.filter((a) => a.isActive).length} active.
          {!isOwner && " Ask the owner to make changes here."}
        </p>
        {isOwner && (
          <button
            type="button"
            onClick={openNew}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Add admin
          </button>
        )}
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Username</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Last sign-in</th>
                <th className="px-4 py-2.5">Active</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {admins.map((admin) => {
                const self = admin.username === me;
                return (
                  <tr key={admin.username} className="border-t border-border">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy">
                        {admin.username}
                        {self && <span className="ml-2 rounded-full bg-sky px-2 py-0.5 text-[11px] text-primary">you</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">{ROLE_INFO[admin.role]}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full border border-border bg-canvas px-2.5 py-1 text-xs font-bold capitalize text-navy">
                        {admin.role.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatePill value={admin.isActive ? "active" : "disabled"} />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {admin.lastLoginAt ? formatDate(admin.lastLoginAt) : "Never"}
                    </td>
                    <td className="px-4 py-3">
                      <Toggle
                        checked={admin.isActive}
                        disabled={!isOwner || self}
                        onChange={() => void toggleActive(admin)}
                        label={`${admin.isActive ? "Disable" : "Enable"} ${admin.username}`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      {isOwner && (
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(admin)}
                            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void remove(admin)}
                            disabled={self}
                            className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <Modal title={isNew ? "Add admin account" : `Edit ${editing.username}`} onClose={() => setEditing(null)} width="max-w-lg">
          <div className="mt-4 grid gap-3">
            <label className={labelClass}>
              Username
              <input
                value={editing.username}
                disabled={!isNew}
                onChange={(event) => setEditing({ ...editing, username: event.target.value })}
                autoComplete="off"
                className={`${fieldClass} disabled:bg-canvas`}
              />
            </label>
            <label className={labelClass}>
              {isNew ? "Password" : "New password (leave blank to keep)"}
              <input
                type="password"
                value={editing.password}
                autoComplete="new-password"
                onChange={(event) => setEditing({ ...editing, password: event.target.value })}
                placeholder={isNew ? "At least 6 characters" : "••••••••"}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Role
              <select
                value={editing.role}
                disabled={editing.username === me && !isNew}
                onChange={(event) => setEditing({ ...editing, role: event.target.value as AdminRole })}
                className={`${fieldClass} disabled:bg-canvas`}
              >
                {roles.map((role) => (
                  <option key={role} value={role}>
                    {role} — {ROLE_INFO[role]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold text-navy">
              <input
                type="checkbox"
                checked={editing.isActive}
                disabled={editing.username === me && !isNew}
                onChange={(event) => setEditing({ ...editing, isActive: event.target.checked })}
              />
              Account enabled (can sign in to admin)
            </label>
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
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
              {busy ? "Saving…" : "Save admin"}
            </button>
          </div>
        </Modal>
      )}
    </AdminPage>
  );
}
