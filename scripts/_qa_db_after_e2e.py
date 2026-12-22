import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _db_env import db_config
import pymysql

cfg = db_config()
conn = pymysql.connect(host=cfg["host"], port=cfg["port"], user=cfg["user"], password=cfg["password"], database=cfg["database"], charset="utf8mb4")
with conn.cursor() as cur:
    print("=== ORDERS ===")
    cur.execute("SELECT id, reference, status, payment_status, fulfillment_status, rx_status, payment_method, total_cents, customer_name, customer_email, coupon_code, created_at FROM orders ORDER BY id DESC")
    for r in cur.fetchall():
        print(r)
    print("=== ORDER_ITEMS ===")
    cur.execute("SELECT order_id, kind, ref, name, qty, unit_price_cents, line_total_cents, requires_rx FROM order_items ORDER BY order_id DESC")
    for r in cur.fetchall():
        print(r)
    print("=== LEADS ===")
    cur.execute("SELECT id, name, email, phone, topic, status, source, created_at FROM leads ORDER BY id DESC LIMIT 8")
    for r in cur.fetchall():
        print(r)
    print("=== USERS ===")
    cur.execute("SELECT id, name, email, phone, created_at FROM users ORDER BY id DESC LIMIT 5")
    for r in cur.fetchall():
        print(r)
    print("=== RX_CASES ===")
    cur.execute("SELECT id, order_id, status, submitted_at FROM rx_cases ORDER BY id DESC LIMIT 5")
    for r in cur.fetchall():
        print(r)
    print("=== COUPONS used ===")
    cur.execute("SELECT code, used_count FROM coupons ORDER BY code")
    for r in cur.fetchall():
        print(r)
conn.close()
