"""
Migrate the local SQLite seed data into the remote MariaDB schema.

Idempotent: uses INSERT ... ON DUPLICATE KEY UPDATE.
Run:  C:\\Python315\\python.exe scripts\\db-migrate-sqlite-to-mariadb.py
"""
import json, os, sqlite3, sys, datetime
from _db_env import db_config
import pymysql

sys.stdout.reconfigure(encoding="utf-8")

SQLITE = os.environ.get("O2GO_DB_PATH", "data/o2go.sqlite")
DB = db_config()
HOST, PORT, USER, PASSWORD, DATABASE = DB["host"], DB["port"], DB["user"], DB["password"], DB["database"]

src = sqlite3.connect(SQLITE)
src.row_factory = sqlite3.Row
dst = pymysql.connect(host=HOST, port=PORT, user=USER, password=PASSWORD, database=DATABASE,
                      connect_timeout=25, charset="utf8mb4", autocommit=False)
dcur = dst.cursor()


def jloads(v, default):
    if v is None:
        return default
    if isinstance(v, (list, dict)):
        return v
    try:
        return json.loads(v)
    except Exception:
        return default


def upsert(table, cols, pk_cols, rows):
    if not rows:
        return 0
    placeholders = ",".join(["%s"] * len(cols))
    updates = ",".join(f"`{c}`=VALUES(`{c}`)" for c in cols if c not in pk_cols)
    sql = f"INSERT INTO `{table}` ({','.join('`'+c+'`' for c in cols)}) VALUES ({placeholders})"
    if updates:
        sql += f" ON DUPLICATE KEY UPDATE {updates}"
    n = 0
    for r in rows:
        dcur.execute(sql, [r.get(c) for c in cols])
        n += 1
    return n


# --------------------------------------------------------------------------
# brands (from catalog.ts static list)
# --------------------------------------------------------------------------
BRANDS = [
    ("inogen", "Inogen", "Lightweight, reliable and engineered for life on the go.",
     "Inogen pioneered the modern portable oxygen concentrator, focused on light weight, quiet operation and long battery life for active users.",
     "2001", "Rove 6"),
    ("oxygo", "OxyGo", "Powerful performance and comfort you can count on.",
     "OxyGo builds compact pulse-dose concentrators designed around comfort, simple controls and easy travel.",
     "2015", "NEXT NG"),
    ("caire", "CAIRE", "Innovative oxygen solutions designed for freedom.",
     "CAIRE offers one of the widest ranges of portable and home concentrators, known for ergonomic design and long runtimes.",
     "1965", "FreeStyle Comfort"),
    ("philips", "Philips Respironics", "Advanced technology for your breathing confidence.",
     "Philips Respironics delivers dependable oxygen therapy equipment trusted by clinicians.",
     "1976", "SimplyGo Mini"),
    ("arya", "ARYA", "Affordable, efficient and built for everyday independence.",
     "ARYA focuses on value — dependable portable oxygen with simple controls at an accessible price.",
     "2018", "ARYA Go"),
]
for i, (slug, name, line, about, founded, flagship) in enumerate(BRANDS):
    dcur.execute(
        """INSERT INTO brands (slug, name, line, about, founded, flagship, position)
           VALUES (%s,%s,%s,%s,%s,%s,%s)
           ON DUPLICATE KEY UPDATE name=VALUES(name), line=VALUES(line), about=VALUES(about),
             founded=VALUES(founded), flagship=VALUES(flagship), position=VALUES(position)""",
        (slug, name, line, about, founded, flagship, i),
    )
print("brands:", len(BRANDS))

# --------------------------------------------------------------------------
# products + variants (from SQLite battery_options)
# --------------------------------------------------------------------------
p_rows = src.execute("SELECT * FROM products ORDER BY position, slug").fetchall()
variant_rows = []
product_cols = [
    "slug", "name", "brand", "type", "price", "image", "gallery", "tagline", "short",
    "weight", "settings", "max_setting", "battery", "battery_hours", "warranty", "noise",
    "faa", "sku", "delivery", "dimensions", "best_for", "included", "position",
    "status", "requires_rx", "inventory_behavior", "stock_status",
]
rows_to_write = []
for r in p_rows:
    rows_to_write.append({
        "slug": r["slug"], "name": r["name"], "brand": r["brand"], "type": r["type"],
        "price": r["price"], "image": r["image"],
        "gallery": json.dumps(jloads(r["gallery"], [])),
        "tagline": r["tagline"], "short": r["short"], "weight": r["weight"],
        "settings": r["settings"], "max_setting": r["max_setting"],
        "battery": r["battery"], "battery_hours": r["battery_hours"],
        "warranty": r["warranty"], "noise": r["noise"], "faa": int(r["faa"] or 0),
        "sku": r["sku"], "delivery": r["delivery"], "dimensions": r["dimensions"],
        "best_for": json.dumps(jloads(r["best_for"], [])),
        "included": json.dumps(jloads(r["included"], [])),
        "position": r["position"],
        "status": "published", "requires_rx": 1, "inventory_behavior": "supplier_on_demand",
        "stock_status": "available",
    })
    opts = src.execute(
        "SELECT * FROM battery_options WHERE product_slug = ? ORDER BY position, option_id",
        (r["slug"],),
    ).fetchall()
    for idx, o in enumerate(opts):
        variant_rows.append({
            "product_slug": r["slug"], "variant_code": o["option_id"],
            "label": o["label"], "price": o["price"], "sku": f"{r['sku']}-{o['option_id']}".upper(),
            "stock_status": "in_stock", "is_active": 1, "position": idx,
        })
upsert("products", product_cols, ["slug"], rows_to_write)
upsert(
    "product_variants",
    ["product_slug", "variant_code", "label", "price", "sku", "stock_status", "is_active", "position"],
    ["product_slug", "variant_code"],
    variant_rows,
)
print("products:", len(rows_to_write), "variants:", len(variant_rows))

# --------------------------------------------------------------------------
# accessories + compatibility
# --------------------------------------------------------------------------
a_rows = src.execute("SELECT * FROM accessories ORDER BY position, id").fetchall()
acc_rows, compat_rows, seen = [], [], set()
for r in a_rows:
    acc_rows.append({
        "id": r["id"], "name": r["name"], "price": r["price"], "image": r["image"],
        "note": r["note"], "is_published": 1, "position": r["position"],
    })
    for slug in jloads(r["fits"], []):
        key = (r["id"], slug)
        if key in seen:
            continue
        seen.add(key)
        compat_rows.append({"accessory_id": r["id"], "product_slug": slug})
upsert("accessories",
       ["id", "name", "price", "image", "note", "is_published", "position"],
       ["id"], acc_rows)
upsert("accessory_compatibility", ["accessory_id", "product_slug"],
       ["accessory_id", "product_slug"], compat_rows)
print("accessories:", len(acc_rows), "compatibility:", len(compat_rows))

# --------------------------------------------------------------------------
# admins (preserve existing hashes) + users + orders
# --------------------------------------------------------------------------
adm_rows = src.execute("SELECT * FROM admins").fetchall()
upsert("admins", ["username", "password_hash", "salt", "role"], ["username"], [
    {"username": a["username"], "password_hash": a["password_hash"], "salt": a["salt"], "role": "owner"}
    for a in adm_rows
])
print("admins:", len(adm_rows))

u_rows = src.execute("SELECT * FROM users").fetchall()
upsert("users", ["name", "email", "phone", "role", "status"], ["email"], [
    {"name": u["name"], "email": u["email"], "phone": u["phone"], "role": u["role"], "status": u["status"]}
    for u in u_rows
])
print("users:", len(u_rows))

# --------------------------------------------------------------------------
# coupons (server-authoritative, replaces client table)
# --------------------------------------------------------------------------
coupons = [
    ("O2GO10", "percent", 10.00, 0, None, None),
    ("WELCOME15", "percent", 15.00, 0, None, None),
    ("SAVE20", "percent", 20.00, 0, None, None),
]
for code, kind, val, min_sub, starts, ends in coupons:
    dcur.execute(
        """INSERT INTO coupons (code, kind, value, min_subtotal_cents, starts_at, ends_at, is_active)
           VALUES (%s,%s,%s,%s,%s,%s,1)
           ON DUPLICATE KEY UPDATE kind=VALUES(kind), value=VALUES(value), is_active=1""",
        (code, kind, val, min_sub, starts, ends),
    )
print("coupons:", len(coupons))

# --------------------------------------------------------------------------
# spec registry definitions + values per product (SOP section 08)
# --------------------------------------------------------------------------
SPEC_DEFS = [
    ("weight", "number", "Weight", "lb", "General", 1, 1, "lower_better"),
    ("dimensions", "text", "Dimensions", "in", "General", 2, 1, "none"),
    ("warranty", "text", "Warranty", "", "General", 3, 1, "none"),
    ("oxygen_delivery", "enum", "Oxygen delivery", "", "Oxygen", 4, 1, "none"),
    ("flow_settings", "text", "Flow settings", "", "Oxygen", 5, 1, "none"),
    ("noise_level", "text", "Noise level", "dB", "Operating", 6, 1, "lower_better"),
    ("battery_type", "text", "Battery", "", "Battery", 7, 1, "none"),
    ("battery_runtime", "number", "Battery runtime", "hours", "Battery", 8, 1, "higher_better"),
    ("faa_compliant", "boolean", "FAA compliant", "", "Travel", 9, 1, "none"),
    ("sku", "text", "SKU", "", "General", 10, 1, "none"),
    ("whats_included", "text", "Included in box", "", "Package", 11, 1, "none"),
]
for code, dtype, label, unit, grp, order, reg, direction in SPEC_DEFS:
    dcur.execute(
        """INSERT INTO spec_definitions
             (code, data_type, label, unit, group_name, display_order, regular_view, comparison_direction)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
           ON DUPLICATE KEY UPDATE data_type=VALUES(data_type), label=VALUES(label),
             unit=VALUES(unit), group_name=VALUES(group_name),
             display_order=VALUES(display_order), regular_view=VALUES(regular_view),
             comparison_direction=VALUES(comparison_direction)""",
        (code, dtype, label, unit, grp, order, reg, direction),
    )

spec_values = []
for r in p_rows:
    slug = r["slug"]
    spec_values += [
        (slug, "weight", None, r["weight"], None, "", None),
        (slug, "dimensions", r["dimensions"], None, None, "", None),
        (slug, "warranty", r["warranty"], None, None, "", None),
        (slug, "oxygen_delivery", r["delivery"], None, None, "", None),
        (slug, "flow_settings", r["settings"], None, None, "", None),
        (slug, "noise_level", r["noise"], None, None, "", None),
        (slug, "battery_type", r["battery"], None, None, "", None),
        (slug, "battery_runtime", None, r["battery_hours"], None, "", None),
        (slug, "faa_compliant", None, None, int(r["faa"] or 0), "", None),
        (slug, "sku", r["sku"], None, None, "", None),
        (slug, "whats_included", ", ".join(jloads(r["included"], [])), None, None, "", None),
    ]
for slug, code, vt, vn, vb, cond, ver in spec_values:
    dcur.execute(
        """INSERT INTO spec_values (product_slug, spec_code, value_text, value_number, value_bool, conditions)
           VALUES (%s,%s,%s,%s,%s,%s)
           ON DUPLICATE KEY UPDATE value_text=VALUES(value_text), value_number=VALUES(value_number),
             value_bool=VALUES(value_bool), conditions=VALUES(conditions)""",
        (slug, code, vt, vn, vb, cond),
    )
print("spec_definitions:", len(SPEC_DEFS), "spec_values:", len(spec_values))

dst.commit()
dcur.execute("SHOW TABLES")
tables = [r[0] for r in dcur.fetchall()]
print("\n--- row counts ---")
for t in sorted(tables):
    dcur.execute(f"SELECT COUNT(*) FROM `{t}`")
    print(f"{t:24s} {dcur.fetchone()[0]}")
dst.close()
src.close()
print("\nmigration complete")
