"""Populate products.description + seo_title + seo_description from real product data (plain text)."""
import sys, json
sys.path.insert(0, "scripts")
from _db_env import db_config
import pymysql

DB = db_config()
conn = pymysql.connect(host=DB["host"], port=DB["port"], user=DB["user"], password=DB["password"],
                       database=DB["database"], charset="utf8mb4", cursorclass=pymysql.cursors.DictCursor)
cur = conn.cursor()
cur.execute("SELECT * FROM products ORDER BY position, slug")
rows = cur.fetchall()

def s(v): return str(v or "").strip()

def make_description(r):
    parts = [s(r["short"])]
    specs = []
    if r["settings"]: specs.append(f"Flow settings: {s(r['settings'])}")
    if r["battery"]: specs.append(f"Battery: {s(r['battery'])}")
    if r["weight"]: specs.append(f"Weight: {r['weight']:.1f} lb")
    if r["noise"]: specs.append(f"Noise level: {s(r['noise'])}")
    if r["warranty"]: specs.append(f"Warranty: {s(r['warranty'])}")
    if r["dimensions"]: specs.append(f"Dimensions: {s(r['dimensions'])}")
    if specs:
        parts.append("Key specifications:\n" + "\n".join("• " + x for x in specs))
    best = json.loads(r["best_for"] or "[]")
    if best:
        parts.append("Best for:\n" + "\n".join("• " + s(x) for x in best))
    inc = json.loads(r["included"] or "[]")
    if inc:
        parts.append("What's included:\n" + "\n".join("• " + s(x) for x in inc))
    if r["faa"]:
        parts.append("Meets FAA acceptance criteria for portable oxygen concentrators — approved for air travel.")
    return "\n\n".join(p for p in parts if p)

def make_seo_title(r):
    name = s(r["name"])
    suffix = " | O2 Go"
    return name if len(name) + len(suffix) > 62 else name + suffix

def make_seo_description(r):
    spec = f"{r['weight']:.1f} lb, {r['settings']} settings, {r['battery']}, {r['warranty']} warranty."
    return (s(r["short"]) + " " + spec).strip()[:158]

updated = 0
for r in rows:
    cur.execute(
        "UPDATE products SET description = %s, seo_title = %s, seo_description = %s WHERE slug = %s",
        (make_description(r), make_seo_title(r), make_seo_description(r), r["slug"]),
    )
    updated += 1
conn.commit()
print("updated", updated)
cur.execute("SELECT slug, description, seo_description FROM products WHERE slug='inogen-rove-6'")
x = cur.fetchone()
print("--- description sample ---"); print(x["description"])
print("--- seo desc ---"); print(x["seo_description"])
conn.close()
