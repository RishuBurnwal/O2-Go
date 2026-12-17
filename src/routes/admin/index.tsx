import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { useAdminAuth } from "@/components/admin/AdminAuth";

export const Route = createFileRoute("/admin/")({
  component: AdminLogin,
});

function AdminLogin() {
  const { ready, username, signIn } = useAdminAuth();
  const navigate = useNavigate();
  const [user, setUser] = useState("admin");
  const [password, setPassword] = useState("admin");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && username) void navigate({ to: "/admin/dashboard" });
  }, [ready, username, navigate]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signIn(user.trim(), password);
      await navigate({ to: "/admin/dashboard" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-border bg-white p-7 shadow-[0_18px_50px_-28px_rgba(15,38,92,0.45)]">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">O2 Go</p>
        <h1 className="mt-1 text-2xl font-extrabold text-navy">Admin sign in</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage orders, products, accessories and customers.
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-username" className="text-sm font-semibold text-navy">
              Username
            </label>
            <input
              id="admin-username"
              value={user}
              onChange={(event) => setUser(event.target.value)}
              autoComplete="username"
              className="mt-1 h-11 w-full rounded-xl border border-border px-3 text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div>
            <label htmlFor="admin-password" className="text-sm font-semibold text-navy">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              className="mt-1 h-11 w-full rounded-xl border border-border px-3 text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          {error && (
            <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full rounded-xl bg-primary font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Default login: <span className="font-mono font-semibold text-navy">admin / admin</span>
        </p>
      </div>
    </div>
  );
}
