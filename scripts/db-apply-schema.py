import os, re, sys
from _db_env import db_config
import pymysql

sys.stdout.reconfigure(encoding="utf-8")

DB = db_config()
HOST, PORT, USER, PASSWORD, DATABASE = DB["host"], DB["port"], DB["user"], DB["password"], DB["database"]

with open("db/schema.sql", encoding="utf-8") as f:
    sql = f.read()

# Strip full-line comments and split on semicolons.
lines = [ln for ln in sql.splitlines() if not ln.strip().startswith("--")]
statements = [s.strip() for s in "\n".join(lines).split(";") if s.strip() and not s.strip().upper().startswith("SET ") ]

conn = pymysql.connect(host=HOST, port=PORT, user=USER, password=PASSWORD, database=DATABASE, connect_timeout=25, charset="utf8mb4")
cur = conn.cursor()
created = 0
for stmt in statements:
    try:
        cur.execute(stmt)
        created += 1
    except Exception as e:
        print("FAILED:", e)
        print(stmt[:300])
        raise SystemExit(1)
conn.commit()
cur.execute("SHOW TABLES")
tables = [r[0] for r in cur.fetchall()]
print(f"executed {created} statements; tables now: {len(tables)}")
for t in tables:
    print(" -", t)
conn.close()
