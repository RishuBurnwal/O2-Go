import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { useAdminAuth } from "@/components/admin/AdminAuth";
import { AdminShell, Toast, formatDate, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminUser } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/users")({
  component: AdminUsers,
});

const EMPTY_USER: { name: string; email: string; phone: string; role: string; status: string } = {
  name: "",
  email: "",
  phone: "",
  role: "customer",
  status: "active",
};

function AdminUsers() {
  const { username, signOut } = useAdminAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [editing, setEditing] = useState<(typeof EMPTY_USER & { id?: number }) | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ users: AdminUser[] }>("/api/admin/users");
      setUsers(res.users);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not load users.", "error");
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
      role: user.role,
      status: user.status,
    });
    setIsNew(false);
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      if (isNew) {
        await adminFetch("/api/admin/users", { method: "POST", body: editing });
        show(`User ${editing.email} created`);
      } else {
        await adminFetch(`/api/admin/users/${editing.id}`, { method: "PATCH", body: editing });
        show(`User ${editing.email} saved`);
      }
      setEditing(null);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save user.", "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (user: AdminUser) => {
    if (typeof window !== "undefined" && !window.confirm(`Delete user "${user.email}"?`)) return;
    try {
      await adminFetch(`/api/admin/users/${user.id}`, { method: "DELETE" });
      show(`User ${user.email} deleted`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete user.", "error");
    }
  };

  return (
    <AdminShell
      title="Users"
      active="users"
      username={username ?? "admin"}
      onSignOut={() => void signOut()}
    >
      <Toast message={message} tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {users.length} customer accounts stored in SQLite. Add, edit, suspend or delete accounts.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Add user
        </button>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">Phone</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Joined</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No users yet. Add your first customer account.
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id} className="border-t border-border">
                    <td className="px-4 py-3 font-semibold text-navy">{user.name || "—"}</td>
                    <td className="px-4 py-3 text-navy">{user.email}</td>
                    <td className="px-4 py-3 text-muted-foreground">{user.phone || "—"}</td>
                    <td className="px-4 py-3 capitalize">{user.role}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${
                          user.status === "active"
                            ? "border-success/40 bg-mint text-success"
                            : "border-red-400/60 bg-red-50 text-red-700"
                        }`}
                      >
                        <span
                          className={`size-2 rounded-full ${
                            user.status === "active" ? "bg-success" : "bg-red-500"
                          }`}
                          aria-hidden
                        />
                        {user.status}
                      </span>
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
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isNew ? "Add user" : `Edit ${editing.email}`}
          className="fixed inset-0 z-40 grid place-items-center bg-navy/40 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setEditing(null);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-white p-5 shadow-xl animate-pop">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-navy">
                {isNew ? "Add user" : "Edit user"}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-navy"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold text-navy sm:col-span-2">
                Name
                <input
                  value={editing.name}
                  onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Email
                <input
                  type="email"
                  value={editing.email}
                  onChange={(event) => setEditing({ ...editing, email: event.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Phone
                <input
                  value={editing.phone}
                  onChange={(event) => setEditing({ ...editing, phone: event.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Role
                <select
                  value={editing.role}
                  onChange={(event) => setEditing({ ...editing, role: event.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-white px-3 font-normal"
                >
                  <option value="customer">customer</option>
                  <option value="admin">admin</option>
                </select>
              </label>
              <label className="text-sm font-semibold text-navy">
                Status
                <select
                  value={editing.status}
                  onChange={(event) => setEditing({ ...editing, status: event.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-white px-3 font-normal"
                >
                  <option value="active">active</option>
                  <option value="suspended">suspended</option>
                </select>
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
                {busy ? "Saving…" : "Save user"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
