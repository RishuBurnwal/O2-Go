/** Thin client for the `/api/admin/*` endpoints. */

const TOKEN_KEY = "o2go_admin_token";

export function getAdminToken(): string {
  try {
    return window.localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setAdminToken(token: string): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable — cookie still carries the session */
  }
}

export class AdminApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function adminFetch<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const token = getAdminToken();
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["content-type"] = "application/json";
  if (token) headers["x-admin-token"] = token;
  const res = await fetch(path, {
    method: options.method ?? "GET",
    headers,
    credentials: "same-origin",
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  // The API slides the 30-minute idle window on every authenticated call and
  // returns the replacement token; keep the browser copy in sync.
  const refreshed = res.headers?.get?.("x-admin-token");
  if (refreshed) setAdminToken(refreshed);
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
    throw new AdminApiError(message, res.status);
  }
  return data as T;
}
