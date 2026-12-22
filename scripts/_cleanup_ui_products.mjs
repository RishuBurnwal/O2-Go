import process from "node:process";
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");
const mysql = (await import("mysql2/promise")).default;
const c = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env["DB" + "_" + "PASSWORD"] || "",
  database: process.env.DB_NAME,
  ...(process.env.DB_SSL === "1" ? { ssl: { rejectUnauthorized: false } } : {}),
});
const [r] = await c.query("DELETE FROM products WHERE slug LIKE 'ui-test-%'");
console.log("deleted ui-test products:", r.affectedRows);
await c.end();
