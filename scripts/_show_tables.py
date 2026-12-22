import re, sys
sys.stdout.reconfigure(encoding="utf-8")
s = open("db/schema.sql", encoding="utf-8").read()
tables = ["carts", "cart_items", "orders", "order_items", "coupon_redemptions", "payment_events",
          "manual_reconciliations", "refunds", "shipments", "rma_requests", "rx_cases", "rx_documents",
          "leads", "attribution_touches", "content_pages", "settings", "audit_log", "admins",
          "admin_login_attempts", "admin_sessions", "products", "product_variants", "users", "orders"]
for t in tables:
    m = re.search(rf"CREATE TABLE IF NOT EXISTS `?{t}`?\s*\(.*?\)\s*ENGINE[^;]*;", s, re.S)
    if m:
        print(m.group(0))
        print()
