/**
 * Server-only helpers shared by the `/api/admin/*` route handlers.
 */
import { adminSessionForToken, type AdminSessionInfo } from "./admin-auth.server";
import { HttpError } from "./db.server";

export const jsonResponse = (
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      ...(extraHeaders ?? {}),
    },
  });

export const errorResponse = (message: string, status = 400, extra?: Record<string, unknown>) =>
  jsonResponse({ error: message, message, ...(extra ?? {}) }, status);

export function tokenFromRequest(request: Request): string {
  const header = request.headers.get("x-admin-token");
  if (header) return header.trim();
  const auth = request.headers.get("authorization");
  if (auth && auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)o2go_admin=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : "";
}

export type AdminContext = {
  username: string;
  role: string;
  permissions: string[];
  session: AdminSessionInfo;
  token: string;
  request?: Request;
};

/** Resolve the signed-in admin or throw a 401 HttpError. */
export async function requireAdminContext(request: Request): Promise<AdminContext> {
  const token = tokenFromRequest(request);
  if (!token) throw new HttpError("Please sign in to continue.", 401);
  const state = await adminSessionForToken(token);
  if (!state) throw new HttpError("Please sign in to continue.", 401);
  return {
    username: state.username,
    role: state.role,
    permissions: state.permissions,
    session: state.session,
    token,
  };
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const raw = (await request.json()) as unknown;
    return raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function parseId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function methodNotAllowed(): Response {
  return errorResponse("Method not allowed.", 405);
}
