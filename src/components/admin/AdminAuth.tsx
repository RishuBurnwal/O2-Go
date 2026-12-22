import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "@tanstack/react-router";

import { adminFetch, setAdminToken } from "@/lib/admin-client";
import { hasPermission, type AdminPermission } from "@/lib/admin-types";

type AdminAuth = {
  ready: boolean;
  username: string | null;
  role: string | null;
  permissions: string[];
  can: (permission: AdminPermission) => boolean;
  /** Unix ms when the current session must re-authenticate (24h absolute cap). */
  sessionEndsAt: number | null;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AdminAuth | null>(null);

/** Idle window mirrored from the API: 30 minutes of no activity ends the session. */
const ADMIN_IDLE_MS = 30 * 60 * 1000;

/** How often an actively used panel pings the API to keep the session alive. */
const HEARTBEAT_MS = 5 * 60 * 1000;

/** Re-check the clock (and end an idle session) this often. */
const IDLE_CHECK_MS = 20 * 1000;

const ACTIVITY_EVENTS: (keyof WindowEventMap)[] = [
  "pointerdown",
  "keydown",
  "wheel",
  "touchstart",
  "focus",
];

type SessionInfo = { idleExpiresAt?: number; absoluteExpiresAt?: number };

function readSessionEnd(payload: unknown): number | null {
  const session = (payload as { session?: SessionInfo } | null)?.session;
  const seconds = session?.absoluteExpiresAt;
  return typeof seconds === "number" && seconds > 0 ? seconds * 1000 : null;
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [username, setUsername] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [sessionEndsAt, setSessionEndsAt] = useState<number | null>(null);
  const lastActivityRef = useRef(Date.now());
  const lastHeartbeatRef = useRef(0);
  const sessionEndsAtRef = useRef<number | null>(null);

  useEffect(() => {
    sessionEndsAtRef.current = sessionEndsAt;
  }, [sessionEndsAt]);

  const applyIdentity = useCallback(
    (data: { username?: string | undefined; role?: string | undefined; permissions?: string[] | undefined }) => {
      setUsername(data.username ?? "admin");
      setRole(data.role ?? null);
      setPermissions(Array.isArray(data.permissions) ? data.permissions : []);
    },
    [],
  );

  const clearIdentity = useCallback(() => {
    setUsername(null);
    setRole(null);
    setPermissions([]);
  }, []);

  const can = useCallback(
    (permission: AdminPermission) => hasPermission(permissions, permission),
    [permissions],
  );

  useEffect(() => {
    let cancelled = false;
    adminFetch<{ username?: string; role?: string; permissions?: string[]; session?: SessionInfo }>("/api/admin/me")
      .then((data) => {
        if (cancelled) return;
        applyIdentity(data);
        setSessionEndsAt(readSessionEnd(data));
      })
      .catch(() => {
        if (!cancelled) clearIdentity();
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [applyIdentity, clearIdentity]);

  const signIn = useCallback(async (user: string, password: string) => {
    const data = await adminFetch<{
      token?: string;
      username?: string;
      role?: string;
      permissions?: string[];
      session?: SessionInfo;
    }>("/api/admin/login", {
      method: "POST",
      body: { username: user, password },
    });
    if (data.token) setAdminToken(data.token);
    applyIdentity({ username: data.username ?? user, role: data.role, permissions: data.permissions });
    setSessionEndsAt(readSessionEnd(data));
    lastActivityRef.current = Date.now();
  }, [applyIdentity]);

  const signOut = useCallback(async () => {
    try {
      await adminFetch("/api/admin/login", { method: "DELETE" });
    } catch {
      /* clear local state regardless */
    }
    setAdminToken("");
    clearIdentity();
    setSessionEndsAt(null);
    void navigate({ to: "/admin" });
  }, [navigate, clearIdentity]);

  /**
   * Session keep-alive.
   *
   * The operator stays signed in as long as they interact at least once every
   * 30 minutes, and never beyond the 24-hour absolute cap the API enforces.
   * A tick every 20s:
   *  - ends the session locally once the idle window or the 24h cap has passed;
   *  - pings `/api/admin/heartbeat` at most every 5 minutes, and only while the
   *    panel is visible with recent activity, so an idle background tab ages out
   *    instead of being kept alive forever.
   */
  useEffect(() => {
    if (!username) return;
    lastActivityRef.current = Date.now();
    lastHeartbeatRef.current = 0;

    const touch = () => {
      lastActivityRef.current = Date.now();
    };
    for (const event of ACTIVITY_EVENTS) window.addEventListener(event, touch, { passive: true });

    const timer = window.setInterval(() => {
      const now = Date.now();
      const cap = sessionEndsAtRef.current;
      if (now - lastActivityRef.current >= ADMIN_IDLE_MS || (cap !== null && now >= cap)) {
        void signOut();
        return;
      }
      const recentlyActive = now - lastActivityRef.current < HEARTBEAT_MS;
      const due = now - lastHeartbeatRef.current >= HEARTBEAT_MS;
      if (recentlyActive && due && document.visibilityState === "visible") {
        lastHeartbeatRef.current = now;
        void adminFetch<{ session?: SessionInfo }>("/api/admin/heartbeat")
          .then((data) => setSessionEndsAt(readSessionEnd(data)))
          .catch(() => clearIdentity());
      }
    }, IDLE_CHECK_MS);

    return () => {
      for (const event of ACTIVITY_EVENTS) window.removeEventListener(event, touch);
      window.clearInterval(timer);
    };
  }, [username, signOut, clearIdentity]);

  const value = useMemo(
    () => ({ ready, username, role, permissions, can, sessionEndsAt, signIn, signOut }),
    [ready, username, role, permissions, can, sessionEndsAt, signIn, signOut],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAdminAuth(): AdminAuth {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAdminAuth must be used inside AdminAuthProvider");
  return ctx;
}
