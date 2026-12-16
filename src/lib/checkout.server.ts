/**
 * Server-only checkout helpers.
 *
 * Imported exclusively from the `/api/checkout/paypal/*` route handlers. It
 * reads PayPal secrets from `process.env` and must never be imported by a
 * client component.
 */

const DEMO_ORDER_PREFIX = "DEMO-ORD-";
const DEMO_CAPTURE_PREFIX = "DEMO-CAP-";
const ID_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomId(length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += ID_CHARS.charAt(Math.floor(Math.random() * ID_CHARS.length));
  }
  return out;
}

export function newDemoOrderId(): string {
  return `${DEMO_ORDER_PREFIX}${randomId(10)}`;
}

export function newDemoCaptureId(): string {
  return `${DEMO_CAPTURE_PREFIX}${randomId(10)}`;
}

export const isDemoOrderId = (id: string): boolean => id.startsWith(DEMO_ORDER_PREFIX);

/**
 * Demo mode is active when the PayPal credentials are missing, or when
 * PAYPAL_ENV is explicitly set to `demo`.
 */
export function isDemoMode(): boolean {
  const env = (process.env["PAYPAL_ENV"] ?? "sandbox").toLowerCase();
  if (env === "demo") return true;
  const clientId = process.env["PAYPAL_CLIENT_ID"];
  const secret = process.env["PAYPAL_CLIENT_SECRET"];
  return !clientId || !secret;
}

/** PayPal REST base URL for the configured environment. */
export function paypalBase(): string {
  const env = (process.env["PAYPAL_ENV"] ?? "sandbox").toLowerCase();
  return env === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
}

/** Exchange client credentials for a short-lived OAuth access token. */
export async function getPaypalAccessToken(): Promise<string | null> {
  const clientId = process.env["PAYPAL_CLIENT_ID"];
  const secret = process.env["PAYPAL_CLIENT_SECRET"];
  if (!clientId || !secret) return null;
  const basic = Buffer.from(`${clientId}:${secret}`).toString("base64");
  try {
    const res = await fetch(`${paypalBase()}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string };
    return data.access_token ?? null;
  } catch {
    return null;
  }
}
