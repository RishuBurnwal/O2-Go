import { createFileRoute } from "@tanstack/react-router";

import { HttpError } from "@/lib/db.server";
import {
  customerForToken,
  customerOrders,
  customerTokenFromRequest,
  deleteCustomerSession,
  loginCustomer,
  registerCustomer,
} from "@/lib/public.server";

const jsonResponse = (body: unknown, status = 200, headers?: Record<string, string>): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      ...(headers ?? {}),
    },
  });

const errorResponse = (message: string, status = 400, extra?: Record<string, unknown>) =>
  jsonResponse({ error: message, message, ...(extra ?? {}) }, status);

const customerCookie = (token: string, maxAge: number): string =>
  `o2go_customer=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;

function readBody(request: Request): Promise<Record<string, unknown>> {
  return request
    .json()
    .then((raw: unknown) =>
      raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {},
    )
    .catch(() => ({}));
}

async function handle(request: Request): Promise<Response> {
  const method = request.method.toUpperCase();
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean);
  // /api/customer/<action>
  const action = parts[2] ?? "";

  try {
    if (action === "register") {
      if (method !== "POST") return errorResponse("Method not allowed.", 405);
      const result = await registerCustomer(await readBody(request));
      return jsonResponse(
        { user: result.user, token: result.token, session: result.session },
        200,
        {
          "set-cookie": customerCookie(result.token, 7 * 24 * 60 * 60),
          "x-customer-token": result.token,
        },
      );
    }
    if (action === "login") {
      if (method === "POST") {
        const result = await loginCustomer(await readBody(request));
        return jsonResponse(
          { user: result.user, token: result.token, session: result.session },
          200,
          {
            "set-cookie": customerCookie(result.token, 7 * 24 * 60 * 60),
            "x-customer-token": result.token,
          },
        );
      }
      if (method === "DELETE") {
        await deleteCustomerSession(customerTokenFromRequest(request));
        return jsonResponse({ ok: true }, 200, {
          "set-cookie": "o2go_customer=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
        });
      }
      return errorResponse("Method not allowed.", 405);
    }
    if (action === "me") {
      const state = await customerForToken(customerTokenFromRequest(request));
      if (!state) return errorResponse("Please sign in to continue.", 401);
      return jsonResponse({ ok: true, user: state.user }, 200, {
        "x-customer-token": state.token,
      });
    }
    if (action === "orders") {
      const state = await customerForToken(customerTokenFromRequest(request));
      if (!state) return errorResponse("Please sign in to continue.", 401);
      return jsonResponse(
        { orders: await customerOrders(String(state.user["email"] ?? "")) },
        200,
        { "x-customer-token": state.token },
      );
    }
    return errorResponse("Not found.", 404);
  } catch (error) {
    if (error instanceof HttpError) {
      return errorResponse(error.message, error.status, error.extra);
    }
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    console.error("[customer-api]", method, url.pathname, message);
    return errorResponse(message, 500);
  }
}

export const Route = createFileRoute("/api/customer/$")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
      DELETE: ({ request }) => handle(request),
      PATCH: ({ request }) => handle(request),
    },
  },
});
