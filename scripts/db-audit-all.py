"""Audit live MariaDB counts vs CSV rows (products, variants, accessories)."""
import csv, json, os, sys
from collections import Counter
from _db_env import db_config
import pymysql

sys.stdout.reconfigure(encoding="utf-8")
DB = db_config()
conn = pymysql.connect(host=DB["host"], port=DB["port"], user=DB["user"], password=DB["password"],
                       database=DB["database"], charset="utf8mb4", connect_timeout=25)
cur = conn.cursor(pymysql.cursors.DictCursor)

def q(sql, *a):
    cur.execute(sql, a)
    return cur.fetchall()

print("tables:", len(q("SHOW TABLES")))
for t in ["products", "product_variants", "accessories", "brands", "coupons", "users", "admins",
          "orders", "order_items", "leads", "reviews", "content_pages", "settings", "faqs",
          "posts", "admin_sessions", "customer_sessions"]:
    try:
        print(f"{t:22s}", q(f"SELECT COUNT(*) c FROM `{t}`")[0]["c"])
    except Exception as e:
        print(f"{t:22s} ERR {e}")

with open("OCS-Products-All.csv", encoding="utf-8-sig", newline="") as fh:
    rows = list(csv.DictReader(fh))
print("csv rows:", len(rows), "types:", Counter(r["Type"] for r in rows))
variable = [r for r in rows if r["Type"] == "variable"]
print("csv variable products:", len(variable))
for r in variable:
    print("  variable:", r["ID"], r["SKU"], r["Name"][:70], "published:", r["Published"])
print("db products:", [p["slug"] for p in q("SELECT slug FROM products ORDER BY position")])
conn.close()
