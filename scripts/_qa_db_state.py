import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _db_env import db_config
import pymysql

cfg = db_config()
conn = pymysql.connect(host=cfg["host"], port=cfg["port"], user=cfg["user"], password=cfg["password"], database=cfg["database"], charset="utf8mb4")
with conn.cursor() as cur:
    for t in ["orders", "order_items", "leads", "users", "rx_cases", "shipments", "refunds", "audit_log", "coupons"]:
        cur.execute(f"SELECT COUNT(*) FROM {t}")
        print(t, cur.fetchone()[0])
    print("--- last orders")
    cur.execute("SELECT id, reference, status, payment_status, fulfillment_status, rx_status, total_cents, created_at FROM orders ORDER BY id DESC LIMIT 5")
    for r in cur.fetchall():
        print(r)
    print("--- coupons")
    cur.execute("SELECT code, used_count FROM coupons ORDER BY code")
    for r in cur.fetchall():
        print(r)
conn.close()
