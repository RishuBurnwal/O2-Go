/**
 * Smoke test for the admin API flows against a throwaway SQLite DB.
 * Usage: node --experimental-strip-types scripts/smoke-admin.ts
 * (Node 24 imports .ts natively, so a plain `node scripts/smoke-admin.ts` works.)
 */
import { once } from "node:events";
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

async function main() {
  const dir = mkdtempSync(path.join(tmpdir(), "o2go-admin-"));
  // Work on a copy of the seeded DB so the smoke run never mutates real data.
  const seeded = path.join(process.cwd(), "data", "o2go.sqlite");
  const testDb = path.join(dir, "test.sqlite");
  if (existsSync(seeded)) copyFileSync(seeded, testDb);
  process.env["O2GO_DB_PATH"] = testDb;
  process.env["STATIC_HOST"] = "1";

  const { createServer } = await import("vite");
  const server = await createServer({
    server: { port: 0, host: "127.0.0.1" },
    logLevel: "error",
  });
  await server.listen();
  const address = server.httpServer?.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const base = `http://127.0.0.1:${port}`;

  const results: string[] = [];
  const check = (name: string, ok: boolean, extra = "") => {
    results.push(`${ok ? "PASS" : "FAIL"} ${name}${extra ? ` — ${extra}` : ""}`);
    if (!ok) process.exitCode = 1;
  };

  try {
    // 1. Unauthenticated access must be rejected.
    const unauth = await fetch(`${base}/api/admin/orders`);
    check("orders requires auth", unauth.status === 401, `status ${unauth.status}`);

    // 2. Bad credentials rejected.
    const bad = await fetch(`${base}/api/admin/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "wrong" }),
    });
    check("bad login rejected", bad.status === 401, `status ${bad.status}`);

    // 3. Default admin login works.
    const login = await fetch(`${base}/api/admin/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "admin" }),
    });
    const loginJson = (await login.json()) as { token?: string; username?: string };
    check("default admin login", login.status === 200 && Boolean(loginJson.token), `status ${login.status}`);
    const token = loginJson.token ?? "";
    const authHeaders = { "content-type": "application/json", "x-admin-token": token };

    // 4. /me works with token.
    const me = await fetch(`${base}/api/admin/me`, { headers: authHeaders });
    check("me with token", me.status === 200, `status ${me.status}`);

    // 5. Products list seeded?
    const products = await fetch(`${base}/api/admin/products`, { headers: authHeaders });
    const productsJson = (await products.json()) as { products?: unknown[] };
    check("products list", products.status === 200 && (productsJson.products?.length ?? 0) > 0, `${productsJson.products?.length ?? 0} products`);

    // 6. Bank-transfer checkout creates a pending order.
    const checkout = await fetch(`${base}/api/checkout/bank-transfer`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "smoke-session",
        lines: [{ kind: "product", slug: "inogen-rove-6", qty: 1 }],
        contact: { email: "smoke@example.com", phone: "5551234567" },
        shipping: {
          fullName: "Smoke Tester",
          line1: "1 Test St",
          city: "Austin",
          state: "TX",
          zip: "78701",
          country: "US",
        },
        delivery: { method: "standard", locationType: "House" },
        rx: { acknowledged: true, sendLater: true },
      }),
    });
    const checkoutJson = (await checkout.json()) as { reference?: string; status?: string; error?: string; message?: string };
    check(
      "bank-transfer creates pending order",
      checkout.status === 200 && checkoutJson.status === "pending" && Boolean(checkoutJson.reference),
      `status ${checkout.status} ref ${checkoutJson.reference} err ${checkoutJson.error ?? ""}`,
    );

    // 7. Order appears in admin list with pending status.
    const orders = await fetch(`${base}/api/admin/orders`, { headers: authHeaders });
    const ordersJson = (await orders.json()) as { orders?: Array<{ reference: string; status: string; id: number }> };
    const created = ordersJson.orders?.find((o) => o.reference === checkoutJson.reference);
    check("order visible in admin list", Boolean(created), `${ordersJson.orders?.length ?? 0} orders`);

    // 8. Admin can change status to confirmed.
    if (created) {
      const patch = await fetch(`${base}/api/admin/orders/${created.id}`, {
        method: "PATCH",
        headers: authHeaders,
        body: JSON.stringify({ status: "confirmed", notes: "smoke test" }),
      });
      const patchJson = (await patch.json()) as { order?: { status: string; notes: string } };
      check("admin status update", patch.status === 200 && patchJson.order?.status === "confirmed", `status ${patch.status}`);
    }

    // 9. User CRUD.
    const createUser = await fetch(`${base}/api/admin/users`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ name: "Test User", email: "user@example.com", phone: "5550001111" }),
    });
    const userJson = (await createUser.json()) as { user?: { id: number; email: string } };
    check("create user", createUser.status === 201 && Boolean(userJson.user?.id), `status ${createUser.status}`);
    if (userJson.user) {
      const updateUser = await fetch(`${base}/api/admin/users/${userJson.user.id}`, {
        method: "PATCH",
        headers: authHeaders,
        body: JSON.stringify({ name: "Updated User", status: "suspended" }),
      });
      const updateJson = (await updateUser.json()) as { user?: { name: string; status: string } };
      check("update user", updateUser.status === 200 && updateJson.user?.status === "suspended", `status ${updateUser.status}`);

      const deleteUser = await fetch(`${base}/api/admin/users/${userJson.user.id}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      check("delete user", deleteUser.status === 200, `status ${deleteUser.status}`);
    }

    // 10. Logout invalidates the session.
    const logout = await fetch(`${base}/api/admin/login`, { method: "DELETE", headers: authHeaders });
    check("logout", logout.status === 200, `status ${logout.status}`);
    const afterLogout = await fetch(`${base}/api/admin/me`, { headers: authHeaders });
    check("logout invalidates session", afterLogout.status === 401, `status ${afterLogout.status}`);
  } finally {
    await server.close();
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* temp dir cleanup best-effort on Windows */
    }
  }

  console.log(results.join("\n"));
  const failed = results.filter((r) => r.startsWith("FAIL"));
  if (failed.length > 0) {
    console.error(`\n${failed.length} check(s) failed`);
    process.exitCode = 1;
  } else {
    console.log("\nAll smoke checks passed");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
