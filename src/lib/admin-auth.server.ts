/**
 * Admin authentication, RBAC, sessions, audit log and team management.
 * Mirrors the production PHP API (`public/api/index.php`).
 */
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

import {
  affected,
  fail,
  getPool,
  hasOwn,
  insertId,
  parseJsonAny,
  query,
  queryOne,
  str,
  translateDbError,
  type Param,
  type Row,
} from "./db.server";

/* ---------------------------------- RBAC ---------------------------------- */

export const ADMIN_ROLES = [
  "owner",
  "admin",
  "catalog",
  "support",
  "finance",
  "rx_reviewer",
  "fulfillment",
  "analytics",
] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

const ROLE_PERMISSIONS: Record<string, string[]> = {
  owner: ["*"],
  admin: [
    "dashboard.view",
    "orders.view",
    "orders.edit",
    "orders.delete",
    "orders.export",
    "catalog.view",
    "catalog.edit",
    "products.delete",
    "accessories.view",
    "accessories.edit",
    "accessories.delete",
    "brands.view",
    "brands.edit",
    "brands.delete",
    "coupons.view",
    "coupons.edit",
    "coupons.delete",
    "content.view",
    "content.edit",
    "content.delete",
    "reviews.view",
    "reviews.edit",
    "reviews.delete",
    "leads.view",
    "leads.edit",
    "leads.delete",
    "customers.view",
    "customers.edit",
    "customers.delete",
    "rx.view",
    "rx.review",
    "fulfillment.view",
    "fulfillment.edit",
    "fulfillment.delete",
    "finance.view",
    "finance.edit",
    "settings.view",
    "settings.edit",
    "audit.view",
    "team.view",
  ],
  catalog: [
    "dashboard.view",
    "catalog.view",
    "catalog.edit",
    "accessories.view",
    "accessories.edit",
    "accessories.delete",
    "brands.view",
    "brands.edit",
    "brands.delete",
    "coupons.view",
    "coupons.edit",
    "coupons.delete",
  ],
  support: [
    "dashboard.view",
    "orders.view",
    "orders.edit",
    "leads.view",
    "leads.edit",
    "leads.delete",
    "customers.view",
    "customers.edit",
    "rx.view",
    "rx.review",
    "content.view",
    "content.edit",
    "reviews.view",
    "reviews.edit",
  ],
  finance: [
    "dashboard.view",
    "orders.view",
    "orders.export",
    "finance.view",
    "finance.edit",
    "coupons.view",
    "coupons.edit",
    "audit.view",
  ],
  rx_reviewer: ["dashboard.view", "orders.view", "rx.view", "rx.review", "customers.view"],
  fulfillment: [
    "dashboard.view",
    "orders.view",
    "orders.edit",
    "fulfillment.view",
    "fulfillment.edit",
    "fulfillment.delete",
    "catalog.view",
  ],
  analytics: [
    "dashboard.view",
    "orders.view",
    "finance.view",
    "catalog.view",
    "leads.view",
    "audit.view",
  ],
};

export async function adminRole(username: string): Promise<string> {
  const row = await queryOne("SELECT role FROM admins WHERE username = ? LIMIT 1", [username]);
  return String(row?.["role"] ?? "");
}

export function adminPermissions(role: string): string[] {
  if (role === "owner") return ["*"];
  return ROLE_PERMISSIONS[role] ?? [];
}

export async function adminCan(username: string, permission: string): Promise<boolean> {
  const permissions = adminPermissions(await adminRole(username));
  return permissions.includes("*") || permissions.includes(permission);
}

export async function requirePermission(username: string, permission: string): Promise<void> {
  if (!(await adminCan(username, permission))) {
    fail("You do not have permission to perform this action.", 403);
  }
}

export async function requireOwner(username: string): Promise<void> {
  if ((await adminRole(username)) !== "owner") {
    fail("Only the owner can manage admin accounts.", 403);
  }
}

/* ---------------------------------- audit --------------------------------- */

export async function auditLog(
  actor: string,
  action: string,
  entity: string,
  entityId: string,
  before: unknown = null,
  after: unknown = null,
  ip = "",
): Promise<void> {
  try {
    await getPool().execute(
      "INSERT INTO audit_log (actor, action, entity, entity_id, before_json, after_json, ip) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [
        actor.slice(0, 60),
        action.slice(0, 80),
        entity.slice(0, 60),
        entityId.slice(0, 120),
        before === null || before === undefined ? null : JSON.stringify(before),
        after === null || after === undefined ? null : JSON.stringify(after),
        ip.slice(0, 64),
      ],
    );
  } catch {
    /* audit must never break the request */
  }
}

export async function listAuditLog(limit = 200, entity = ""): Promise<Row[]> {
  const safeLimit = Math.max(1, Math.min(500, Math.trunc(limit) || 200));
  const params: Param[] = [];
  let sql = "SELECT * FROM audit_log";
  if (entity !== "") {
    sql += " WHERE entity = ?";
    params.push(entity);
  }
  sql += ` ORDER BY id DESC LIMIT ${safeLimit}`;
  const rows = await query(sql, params);
  return rows.map((row) => ({
    id: Number(row["id"]),
    actor: str(row["actor"], ""),
    action: str(row["action"], ""),
    entity: str(row["entity"], ""),
    entityId: str(row["entity_id"], ""),
    before: parseJsonAny(row["before_json"]),
    after: parseJsonAny(row["after_json"]),
    ip: str(row["ip"], ""),
    createdAt: str(row["created_at"], ""),
  }));
}

/* ------------------------------ admin accounts ---------------------------- */

const ADMIN_MAX_FAILED_LOGINS = 5;
const ADMIN_LOCK_SECONDS = 900;
export const ADMIN_IDLE_SECONDS = 1800;
export const ADMIN_MAX_SESSION_SECONDS = 86400;

function hashLegacySha256(password: string, salt: string): string {
  // Kept only for legacy rows; matches PHP's hash('sha256', salt . ':' . password).
  return require("node:crypto")
    .createHash("sha256")
    .update(`${salt}:${password}`)
    .digest("hex") as string;
}

async function recordLoginAttempt(username: string, success: boolean, ip: string): Promise<void> {
  try {
    await getPool().execute(
      "INSERT INTO admin_login_attempts (username, ip, success) VALUES (?, ?, ?)",
      [username.slice(0, 60), ip.slice(0, 64), success ? 1 : 0],
    );
  } catch {
    /* non-fatal */
  }
}

export async function verifyAdmin(username: string, password: string, ip = ""): Promise<boolean> {
  const row = await queryOne(
    "SELECT password_hash, salt, is_active, locked_until FROM admins WHERE username = ? LIMIT 1",
    [username],
  );
  if (!row || Number(row["is_active"] ?? 0) !== 1) return false;

  const lockedUntil = row["locked_until"] ? String(row["locked_until"]) : "";
  if (lockedUntil) {
    const lockedMs = new Date(lockedUntil.replace(" ", "T") + (lockedUntil.includes("Z") ? "" : "Z")).getTime();
    if (Number.isFinite(lockedMs) && lockedMs > Date.now()) return false;
  }

  const stored = String(row["password_hash"] ?? "");
  let ok = false;
  if (stored.startsWith("$2") || stored.startsWith("$argon2")) {
    try {
      ok = await bcrypt.compare(password, stored);
    } catch {
      ok = false;
    }
  } else {
    ok = hashLegacySha256(password, String(row["salt"] ?? "")) === stored.toLowerCase();
  }

  if (ok) {
    if (!stored.startsWith("$")) {
      try {
        const upgraded = await bcrypt.hash(password, 10);
        await getPool().execute(
          "UPDATE admins SET password_hash = ?, salt = '', failed_login_count = 0, locked_until = NULL, last_login_at = NOW() WHERE username = ?",
          [upgraded, username],
        );
      } catch {
        await getPool().execute(
          "UPDATE admins SET failed_login_count = 0, locked_until = NULL, last_login_at = NOW() WHERE username = ?",
          [username],
        );
      }
    } else {
      await getPool().execute(
        "UPDATE admins SET failed_login_count = 0, locked_until = NULL, last_login_at = NOW() WHERE username = ?",
        [username],
      );
    }
    await recordLoginAttempt(username, true, ip);
    return true;
  }

  const countRow = await queryOne(
    "SELECT failed_login_count FROM admins WHERE username = ? LIMIT 1",
    [username],
  );
  const count = Number(countRow?.["failed_login_count"] ?? 0) + 1;
  if (count >= ADMIN_MAX_FAILED_LOGINS) {
    await getPool().execute(
      "UPDATE admins SET failed_login_count = ?, locked_until = DATE_ADD(NOW(), INTERVAL ? SECOND) WHERE username = ?",
      [count, ADMIN_LOCK_SECONDS, username],
    );
  } else {
    await getPool().execute("UPDATE admins SET failed_login_count = ? WHERE username = ?", [
      count,
      username,
    ]);
  }
  await recordLoginAttempt(username, false, ip);
  return false;
}

export async function ensureDefaultAdmin(): Promise<void> {
  const row = await queryOne("SELECT username FROM admins WHERE username = ? LIMIT 1", ["admin"]);
  if (row) return;
  const hash = await bcrypt.hash("admin", 10);
  await getPool().execute(
    "INSERT INTO admins (username, password_hash, salt, role, is_active) VALUES (?, ?, '', 'owner', 1)",
    ["admin", hash],
  );
}

export type AdminSessionInfo = {
  idleExpiresAt: number;
  absoluteExpiresAt: number;
  idleSeconds: number;
};

function createdAtMs(row: Row): number {
  const raw = String(row["created_at"] ?? "");
  if (!raw) return Date.now();
  const iso = raw.includes("T") ? raw : raw.replace(" ", "T");
  const ms = new Date(iso + (iso.endsWith("Z") ? "" : "Z")).getTime();
  return Number.isFinite(ms) ? ms : Date.now();
}

export async function createAdminSession(
  username: string,
  meta: { ip?: string; userAgent?: string } = {},
): Promise<{ token: string; session: AdminSessionInfo }> {
  const now = Date.now();
  await getPool().execute("DELETE FROM admin_sessions WHERE expires_at < ?", [now]);
  const token = randomBytes(32).toString("hex");
  const idleMs = Math.min(now + ADMIN_IDLE_SECONDS * 1000, now + ADMIN_MAX_SESSION_SECONDS * 1000);
  await getPool().execute(
    "INSERT INTO admin_sessions (token, username, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?)",
    [
      token,
      username,
      idleMs,
      (meta.ip ?? "").slice(0, 64),
      (meta.userAgent ?? "").slice(0, 255),
    ],
  );
  return {
    token,
    session: {
      idleExpiresAt: Math.round(idleMs / 1000),
      absoluteExpiresAt: Math.round((now + ADMIN_MAX_SESSION_SECONDS * 1000) / 1000),
      idleSeconds: ADMIN_IDLE_SECONDS,
    },
  };
}

export type AdminSessionState = {
  username: string;
  role: string;
  permissions: string[];
  session: AdminSessionInfo;
};

/** Validate a session token, slide its idle window and return identity + meta. */
export async function adminSessionForToken(token: string): Promise<AdminSessionState | null> {
  if (!token) return null;
  const row = await queryOne("SELECT * FROM admin_sessions WHERE token = ? LIMIT 1", [token]);
  if (!row) return null;
  const now = Date.now();
  const created = createdAtMs(row);
  const absoluteMs = created + ADMIN_MAX_SESSION_SECONDS * 1000;
  if (now >= Number(row["expires_at"] ?? 0) || now >= absoluteMs) {
    await getPool().execute("DELETE FROM admin_sessions WHERE token = ?", [token]);
    return null;
  }
  const admin = await queryOne(
    "SELECT username, role, is_active FROM admins WHERE username = ? LIMIT 1",
    [String(row["username"])],
  );
  if (!admin || Number(admin["is_active"] ?? 0) !== 1) {
    await getPool().execute("DELETE FROM admin_sessions WHERE token = ?", [token]);
    return null;
  }
  const newIdle = Math.min(now + ADMIN_IDLE_SECONDS * 1000, absoluteMs);
  await getPool().execute("UPDATE admin_sessions SET expires_at = ? WHERE token = ?", [
    newIdle,
    token,
  ]);
  const role = String(admin["role"] ?? "admin");
  return {
    username: String(admin["username"]),
    role,
    permissions: adminPermissions(role),
    session: {
      idleExpiresAt: Math.round(newIdle / 1000),
      absoluteExpiresAt: Math.round(absoluteMs / 1000),
      idleSeconds: ADMIN_IDLE_SECONDS,
    },
  };
}

export async function adminUsernameForToken(token: string): Promise<string | null> {
  const state = await adminSessionForToken(token);
  return state ? state.username : null;
}

export async function isAdminToken(token: string): Promise<boolean> {
  return (await adminSessionForToken(token)) !== null;
}

export async function deleteAdminSession(token: string): Promise<void> {
  if (!token) return;
  await getPool().execute("DELETE FROM admin_sessions WHERE token = ?", [token]);
}

/* ------------------------------ team (admins) ----------------------------- */

export async function listAdmins(): Promise<Row[]> {
  const rows = await query(
    "SELECT username, role, is_active, created_at, updated_at, last_login_at, failed_login_count, locked_until FROM admins ORDER BY FIELD(role, 'owner'), username",
  );
  return rows.map((row) => ({
    username: str(row["username"], ""),
    role: str(row["role"], "admin"),
    isActive: Number(row["is_active"] ?? 0) === 1,
    createdAt: str(row["created_at"], ""),
    updatedAt: str(row["updated_at"], ""),
    lastLoginAt: row["last_login_at"] ? str(row["last_login_at"], "") : null,
    failedLoginCount: Number(row["failed_login_count"] ?? 0),
    lockedUntil: row["locked_until"] ? str(row["locked_until"], "") : null,
  }));
}

export async function getAdminRow(username: string): Promise<Row | null> {
  const row = await queryOne("SELECT * FROM admins WHERE username = ? LIMIT 1", [username]);
  return row ?? null;
}

export async function saveAdmin(
  input: Record<string, unknown>,
  _actor: string,
): Promise<{ admins: Row[]; username: string }> {
  const username = str(input["username"], "").trim();
  if (!/^[a-zA-Z0-9._-]{3,60}$/.test(username)) {
    fail("Username must be 3–60 characters (letters, numbers, . _ -).", 400);
  }
  const existing = await getAdminRow(username);
  const role = hasOwn(input, "role") ? str(input["role"], "") : str(existing?.["role"], "support");
  if (!(ADMIN_ROLES as readonly string[]).includes(role)) fail("Invalid role.", 400);
  const password = str(input["password"], "");
  const isActive = hasOwn(input, "isActive")
    ? input["isActive"]
      ? 1
      : 0
    : Number(existing?.["is_active"] ?? 1);

  if (!existing) {
    if (password.length < 6) fail("Password must be at least 6 characters.", 400);
    const hash = await bcrypt.hash(password, 10);
    try {
      await getPool().execute(
        "INSERT INTO admins (username, password_hash, salt, role, is_active) VALUES (?, ?, '', ?, ?)",
        [username, hash, role, isActive],
      );
    } catch (error) {
      translateDbError(error, "An admin with that username already exists.");
    }
  } else {
    const sets = ["role = ?", "is_active = ?"];
    const params: Param[] = [role, isActive];
    if (password !== "") {
      if (password.length < 6) fail("Password must be at least 6 characters.", 400);
      const hash = await bcrypt.hash(password, 10);
      sets.push("password_hash = ?", "salt = ''", "failed_login_count = 0", "locked_until = NULL");
      params.push(hash);
    }
    params.push(username);
    await getPool().execute(`UPDATE admins SET ${sets.join(", ")} WHERE username = ?`, params);
    if (isActive !== 1) {
      await getPool().execute("DELETE FROM admin_sessions WHERE username = ?", [username]);
    }
  }
  return { admins: await listAdmins(), username };
}

export async function deleteAdminAccount(username: string): Promise<boolean> {
  const [result] = await getPool().execute("DELETE FROM admins WHERE username = ?", [username]);
  if (affected(result) === 0) return false;
  await getPool().execute("DELETE FROM admin_sessions WHERE username = ?", [username]);
  return true;
}

export async function changeOwnPassword(
  username: string,
  current: string,
  next: string,
  currentToken: string,
): Promise<void> {
  if (next.length < 6) fail("New password must be at least 6 characters.", 400);
  if (!(await verifyAdmin(username, current))) fail("Current password is incorrect.", 400);
  const hash = await bcrypt.hash(next, 10);
  await getPool().execute("UPDATE admins SET password_hash = ?, salt = '' WHERE username = ?", [
    hash,
    username,
  ]);
  if (currentToken) {
    await getPool().execute("DELETE FROM admin_sessions WHERE username = ? AND token <> ?", [
      username,
      currentToken,
    ]);
  }
}

export { insertId as _insertId };
