import sys
from _db_env import db_config
import pymysql

sys.stdout.reconfigure(encoding="utf-8")

DB = db_config()
HOST, PORT, USER, PASSWORD, DATABASE = DB["host"], DB["port"], DB["user"], DB["password"], DB["database"]

conn = pymysql.connect(
    host=HOST, port=PORT, user=USER, password=PASSWORD, database=DATABASE,
    connect_timeout=20, charset="utf8mb4",
)
cur = conn.cursor()

cur.execute("SELECT VERSION(), DATABASE(), CURRENT_USER()")
print("server:", cur.fetchone())

cur.execute("SHOW TABLES")
tables = [r[0] for r in cur.fetchall()]
print("tables:", len(tables))
for t in tables:
    print(" -", t)

print("\n--- TABLE DETAILS ---")
for t in tables:
    cur.execute(f"SELECT COUNT(*) FROM `{t}`")
    count = cur.fetchone()[0]
    cur.execute(f"SHOW CREATE TABLE `{t}`")
    ddl = cur.fetchone()[1]
    cur.execute(f"SHOW TABLE STATUS LIKE '{t}'")
    row = cur.fetchone()
    cur.execute(f"DESCRIBE `{t}`")
    cols = cur.fetchall()
    print(f"\n## {t} (rows={count})")
    print("columns:", len(cols))
    for c in cols:
        print("   ", c)
    print(ddl)

cur.execute(
    "SELECT TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME "
    "FROM information_schema.KEY_COLUMN_USAGE "
    "WHERE TABLE_SCHEMA = %s AND REFERENCED_TABLE_NAME IS NOT NULL",
    (DATABASE,),
)
fks = cur.fetchall()
print("\n--- FOREIGN KEYS:", len(fks))
for fk in fks:
    print(" ", fk)

cur.execute("SHOW TRIGGERS")
print("\n--- TRIGGERS ---")
for tr in cur.fetchall():
    print(" ", tr)

cur.execute("SHOW PROCEDURE STATUS WHERE Db = %s", (DATABASE,))
procs = cur.fetchall()
cur.execute("SHOW FUNCTION STATUS WHERE Db = %s", (DATABASE,))
funcs = cur.fetchall()
print("\n--- ROUTINES (procs=%d funcs=%d) ---" % (len(procs), len(funcs)))
for p in procs + funcs:
    print(" ", p[1], p[3])

conn.close()
