/** Thin client for the storefront `/api/customer/*` endpoints. */

const TOKEN_KEY = "o2go_customer_token";

export type CustomerUser = {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  createdAt: string;
  lastLoginAt?: string | null;
};

export type CustomerOrder = {
  reference: string;
  status: string;
  paymentStatus: string;
  totalCents: number;
  createdAt: string;
};

type SessionInfo = { idleExpiresAt?: number; absoluteExpiresAt?: number };

export type CustomerSession = {
  token: string;
  user: CustomerUser;
  session?: SessionInfo;
};

export class CustomerApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getCustomerToken(): string {
  try {
    return window.localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setCustomerToken(token: string): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable — cookie still carries the session */
  }
}

export async function customerFetch<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const token = getCustomerToken();
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["content-type"] = "application/json";
  if (token) headers["x-customer-token"] = token;
  const res = await fetch(path, {
    method: options.method ?? "GET",
    headers,
    credentials: "same-origin",
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  // The API slides the 7-day idle window on authenticated calls and returns
  // the replacement token; keep the browser copy in sync.
  const refreshed = res.headers?.get?.("x-customer-token");
  if (refreshed) setCustomerToken(refreshed);
  let data: unknown = {};
  try {
    data = await res.json();
  } catch {
    /* non-json response */
  }
  if (!res.ok) {
    const record = (data ?? {}) as Record<string, unknown>;
    const message =
      typeof record["message"] === "string"
        ? record["message"]
        : typeof record["error"] === "string"
          ? record["error"]
          : `Request failed (${res.status})`;
    throw new CustomerApiError(message, res.status);
  }
  return data as T;
}
