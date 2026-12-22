import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  customerFetch,
  getCustomerToken,
  setCustomerToken,
  type CustomerSession,
  type CustomerUser,
} from "@/lib/customer-client";

type CustomerAuth = {
  ready: boolean;
  user: CustomerUser | null;
  signIn: (email: string, password: string) => Promise<void>;
  register: (input: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<CustomerAuth | null>(null);

export function CustomerAuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<CustomerUser | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Only ask the API who we are when this browser holds a customer token;
    // otherwise skip the request (a 401 on every page load is just noise).
    if (!getCustomerToken()) {
      setReady(true);
      return;
    }
    customerFetch<{ ok: boolean; user: CustomerUser }>("/api/customer/me")
      .then((data) => {
        if (!cancelled && data.user) setUser(data.user);
      })
      .catch(() => {
        if (!cancelled) {
          setCustomerToken("");
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const applySession = useCallback((data: CustomerSession) => {
    if (data.token) setCustomerToken(data.token);
    setUser(data.user);
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const data = await customerFetch<CustomerSession>("/api/customer/login", {
        method: "POST",
        body: { email, password },
      });
      applySession(data);
    },
    [applySession],
  );

  const register = useCallback(
    async (input: { name: string; email: string; phone: string; password: string }) => {
      const data = await customerFetch<CustomerSession>("/api/customer/register", {
        method: "POST",
        body: input,
      });
      applySession(data);
    },
    [applySession],
  );

  const signOut = useCallback(async () => {
    try {
      await customerFetch<{ ok: boolean }>("/api/customer/login", { method: "DELETE" });
    } catch {
      /* clear local state even if the server call failed */
    }
    setCustomerToken("");
    setUser(null);
  }, []);

  const value = useMemo<CustomerAuth>(
    () => ({ ready, user, signIn, register, signOut }),
    [ready, user, signIn, register, signOut],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCustomerAuth(): CustomerAuth {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCustomerAuth must be used inside CustomerAuthProvider");
  return ctx;
}
