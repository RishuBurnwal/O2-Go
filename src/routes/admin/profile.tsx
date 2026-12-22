import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { AdminPage, fieldClass, labelClass } from "@/components/admin/AdminPage";
import { Toast, useToastMessage } from "@/components/admin/AdminShell";
import { useAdminAuth } from "@/components/admin/AdminAuth";
import { adminFetch, AdminApiError, setAdminToken } from "@/lib/admin-client";

export const Route = createFileRoute("/admin/profile")({
  component: AdminProfile,
});

function AdminProfile() {
  const { username } = useAdminAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  const submit = async () => {
    if (!currentPassword || !newPassword) {
      show("Enter your current and new password.", "error");
      return;
    }
    if (newPassword.length < 6) {
      show("New password must be at least 6 characters.", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      show("New password and confirmation do not match.", "error");
      return;
    }
    setBusy(true);
    try {
      const res = await adminFetch<{ ok: boolean; token?: string }>("/api/admin/account", {
        method: "POST",
        body: { currentPassword, newPassword },
      });
      if (res.token) setAdminToken(res.token);
      show("Password updated.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not change password.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminPage title="My account" active="profile">
      <Toast message={message} tone={tone} />

      <div className="max-w-xl rounded-2xl border border-border bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-navy">Signed in as {username ?? "admin"}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Change the password you use to sign in to the admin panel. You will stay signed in on this device.
        </p>

        <div className="mt-4 grid gap-3">
          <label className={labelClass}>
            Current password
            <input
              type="password"
              value={currentPassword}
              autoComplete="current-password"
              onChange={(event) => setCurrentPassword(event.target.value)}
              className={fieldClass}
            />
          </label>
          <label className={labelClass}>
            New password
            <input
              type="password"
              value={newPassword}
              autoComplete="new-password"
              onChange={(event) => setNewPassword(event.target.value)}
              className={fieldClass}
            />
          </label>
          <label className={labelClass}>
            Confirm new password
            <input
              type="password"
              value={confirmPassword}
              autoComplete="new-password"
              onChange={(event) => setConfirmPassword(event.target.value)}
              className={fieldClass}
            />
          </label>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={() => void submit()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {busy ? "Saving…" : "Update password"}
          </button>
        </div>
      </div>
    </AdminPage>
  );
}
