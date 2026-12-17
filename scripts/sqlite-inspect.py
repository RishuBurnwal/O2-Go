import sqlite3, json, sys, os
sys.stdout.reconfigure(encoding="utf-8")

db = r"data/o2go.sqlite"
print("exists:", os.path.exists(db), "size:", os.path.getsize(db) if os.path.exists(db) else 0)
conn = sqlite3.connect(db)
cur = conn.cursor()
cur.execute("SELECT name, sql FROM sqlite_master WHERE type='table' ORDER BY name")
tables = cur.fetchall()
for name, sql in tables:
    cur.execute(f"SELECT COUNT(*) FROM \"{name}\"")
    cnt = cur.fetchone()[0]
    print(f"\n## {name} rows={cnt}")
    print(sql)

print("\n--- samples ---")
for t in ["products", "battery_options", "accessories", "admins", "users", "orders", "order_items"]:
    try:
        cur.execute(f"SELECT * FROM \"{t}\" LIMIT 1")
        cols = [d[0] for d in cur.description]
        row = cur.fetchone()
        print(t, cols)
        if row:
            print("  ", str(row)[:400])
    except Exception as e:
        print(t, "ERR", e)
conn.close()
