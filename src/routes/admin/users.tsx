import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Modal, confirmAction, fieldClass, labelClass, Toggle } from "@/components/admin/AdminPage";
import { StatePill, Toast, formatDate, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminUser } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/users")({
  component: AdminCustomers,
});

type Draft = { id?: number; name: string; email: string; phone: string; status: string; password: string };

const EMPTY_USER: Draft = { name: "", email: "", phone: "", status: "active", password: "" };

function AdminCustomers() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toggling, setToggling] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ users: AdminUser[] }>("/api/admin/users");
      setUsers(res.users);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not load customers.", "error");
    }
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing({ ...EMPTY_USER });
    setIsNew(true);
  };

  const openEdit = (user: AdminUser) => {
    setEditing({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      status: user.status,
      password: "",
    });
    setIsNew(false);
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      if (isNew) {
        await adminFetch("/api/admin/users", { method: "POST", body: editing });
        show(`Customer ${editing.email} created`);
      } else {
        await adminFetch(`/api/admin/users/${editing.id}`, { method: "PATCH", body: editing });
        show(`Customer ${editing.email} saved`);
      }
      setEditing(null);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save customer.", "error");
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (user: AdminUser) => {
    const next = user.status === "active" ? "suspended" : "active";
    setToggling(user.id);
    try {
      await adminFetch(`/api/admin/users/${user.id}`, { method: "PATCH", body: { status: next } });
      show(`${user.email} is now ${next}`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update customer.", "error");
    } finally {
      setToggling(null);
    }
  };

  const remove = async (user: AdminUser) => {
    if (!confirmAction(`Delete customer account "${user.email}"?`)) return;
    try {
      await adminFetch(`/api/admin/users/${user.id}`, { method: "DELETE" });
      show(`Customer ${user.email} deleted`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete customer.", "error");
    }
  };

  const query = search.trim().toLowerCase();
  const filtered = query
    ? users.filter(
        (u) =>
          u.name.toLowerCase().includes(query) ||
          u.email.toLowerCase().includes(query) ||
          u.phone.toLowerCase().includes(query),
      )
    : users;

  return (
    <AdminPage title="Customers" active="users">
      <Toast message={message} tone={tone} />

      <div className="rounded-xl border border-sky bg-sky/60 px-4 py-3 text-sm text-navy">
        These are <strong>customers</strong> — people who register themselves on the storefront to order. Website
        staff with admin access are managed separately under{" "}
        <strong>Admin team</strong>.
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {users.length} customer accounts. Suspend an account to block its sign-in immediately.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, email, phone"
            aria-label="Search customers"
            className="h-10 w-56 rounded-lg border border-border bg-white px-3 text-sm text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
          <button
            type="button"
            onClick={openNew}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Add customer
          </button>
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Customer</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">Phone</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Active</th>
                <th className="px-4 py-2.5">Joined</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    {users.length === 0
                      ? "No customers yet. They appear here after registering on the storefront."
                      : "No customers match your search."}
                  </td>
                </tr>
              ) : (
                filtered.map((user) => (
                  <tr key={user.id} className="border-t border-border">
                    <td className="px-4 py-3 font-semibold text-navy">{user.name || "—"}</td>
                    <td className="px-4 py-3 text-navy">{user.email}</td>
                    <td className="px-4 py-3 text-muted-foreground">{user.phone || "—"}</td>
                    <td className="px-4 py-3">
                      <StatePill value={user.status} />
                    </td>
                    <td className="px-4 py-3">
                      <Toggle
                        checked={user.status === "active"}
                        disabled={toggling === user.id}
                        onChange={() => void toggleActive(user)}
                        label={`${user.status === "active" ? "Suspend" : "Activate"} ${user.email}`}
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(user.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(user)}
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void remove(user)}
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

      {editing && (
        <Modal
          title={isNew ? "Add customer" : `Edit ${editing.email}`}
          onClose={() => setEditing(null)}
          width="max-w-xl"
        >
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className={`${labelClass} sm:col-span-2`}>
              Name
              <input
                value={editing.name}
                onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Email
              <input
                type="email"
                value={editing.email}
                onChange={(event) => setEditing({ ...editing, email: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Phone
              <input
                value={editing.phone}
                onChange={(event) => setEditing({ ...editing, phone: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Status
              <select
                value={editing.status}
                onChange={(event) => setEditing({ ...editing, status: event.target.value })}
                className={fieldClass}
              >
                <option value="active">active</option>
                <option value="suspended">suspended</option>
              </select>
            </label>
            <label className={labelClass}>
              {isNew ? "Password" : "Reset password (optional)"}
              <input
                type="password"
                value={editing.password}
                autoComplete="new-password"
                onChange={(event) => setEditing({ ...editing, password: event.target.value })}
                placeholder={isNew ? "At least 6 characters" : "Leave blank to keep"}
                className={fieldClass}
              />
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
              {busy ? "Saving…" : "Save customer"}
            </button>
          </div>
        </Modal>
      )}
    </AdminPage>
  );
}
