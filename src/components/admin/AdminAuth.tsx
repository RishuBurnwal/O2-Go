import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";

import { adminFetch, setAdminToken } from "@/lib/admin-client";

type AdminAuth = {
  ready: boolean;
  username: string | null;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AdminAuth | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [username, setUsername] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    adminFetch<{ username?: string }>("/api/admin/me")
      .then((data) => {
        if (cancelled) return;
        setUsername(data.username ?? "admin");
      })
      .catch(() => {
        if (!cancelled) setUsername(null);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (user: string, password: string) => {
    const data = await adminFetch<{ token?: string; username?: string }>("/api/admin/login", {
      method: "POST",
      body: { username: user, password },
    });
    if (data.token) setAdminToken(data.token);
    setUsername(data.username ?? user);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await adminFetch("/api/admin/login", { method: "DELETE" });
    } catch {
      /* clear local state regardless */
    }
    setAdminToken("");
    setUsername(null);
    void navigate({ to: "/admin" });
  }, [navigate]);

  const value = useMemo(
    () => ({ ready, username, signIn, signOut }),
    [ready, username, signIn, signOut],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAdminAuth(): AdminAuth {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAdminAuth must be used inside AdminAuthProvider");
  return ctx;
}
