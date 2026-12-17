import os, sys, datetime
from _db_env import db_config
import pymysql

sys.stdout.reconfigure(encoding="utf-8")

DB = db_config()
HOST, PORT, USER, PASSWORD, DATABASE = DB["host"], DB["port"], DB["user"], DB["password"], DB["database"]

out_dir = os.path.join("db", "backup")
os.makedirs(out_dir, exist_ok=True)
stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
out_file = os.path.join(out_dir, f"{DATABASE}-{stamp}-before-schema.sql")

conn = pymysql.connect(host=HOST, port=PORT, user=USER, password=PASSWORD, database=DATABASE, connect_timeout=25, charset="utf8mb4")
cur = conn.cursor()
cur.execute("SHOW TABLES")
tables = [r[0] for r in cur.fetchall()]

lines = [
    "-- O2 Go Hub remote MariaDB backup (taken before schema apply)",
    f"-- database: {DATABASE}",
    f"-- taken_at: {datetime.datetime.utcnow().isoformat()}Z",
    f"-- tables: {len(tables)}",
    "SET NAMES utf8mb4;",
    "",
]
if not tables:
    lines.append("-- (database was empty: 0 tables)")
else:
    for t in tables:
        cur.execute(f"SHOW CREATE TABLE `{t}`")
        ddl = cur.fetchone()[1]
        lines.append(ddl + ";")
        lines.append("")

with open(out_file, "w", encoding="utf-8") as f:
    f.write("\n".join(lines))
print("backup written:", out_file, "tables:", len(tables))
print("size:", os.path.getsize(out_file))
conn.close()
