import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _db_env import db_config
import pymysql

cfg = db_config()
conn = pymysql.connect(host=cfg["host"], port=cfg["port"], user=cfg["user"], password=cfg["password"], database=cfg["database"], charset="utf8mb4")
with conn.cursor() as cur:
    cur.execute("SELECT `key`, LEFT(CAST(`value` AS CHAR), 80) FROM settings ORDER BY `key`")
    for r in cur.fetchall():
        print(r[0], "=", r[1])
    print("---")
    cur.execute("SELECT slug, name, price FROM products ORDER BY slug LIMIT 12")
    for r in cur.fetchall():
        print(r)
conn.close()
