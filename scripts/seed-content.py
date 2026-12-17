"""Seed DB-driven site content + fix catalog integrity from OCS-Products-All.csv.

Idempotent: uses INSERT ... ON DUPLICATE KEY UPDATE / targeted UPDATEs.
Content mirrors the static catalog in src/lib/catalog.ts so the site can read
everything from the database server.
"""
import csv
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _db_env import db_config  # noqa: E402

import pymysql  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")

conn = pymysql.connect(
    charset="utf8mb4",
    cursorclass=pymysql.cursors.DictCursor,
    autocommit=False,
    **db_config(),
)
cur = conn.cursor()
cur.execute("SET time_zone = '+00:00'")


def slugify(raw: str) -> str:
    s = re.sub(r"[\u00ae\u2122]", "", raw or "")
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()
    return re.sub(r"-+", "-", s)


def money(raw: str):
    s = (raw or "").strip().replace(",", "").replace("$", "")
    if not s:
        return None
    try:
        return round(float(s), 2)
    except ValueError:
        return None


# ---------------------------------------------------------------------------
# 1. Store settings (previously hardcoded in src/lib/catalog.ts)
# ---------------------------------------------------------------------------
store_settings = {
    "store.contact": {
        "name": "O2 Go",
        "phone": "(888) 564-6907",
        "phoneHref": "tel:+18885646907",
        "email": "support@o2go.com",
    },
    "store.hours": ["Mon – Fri: 9am – 6pm EST", "Sat: 10am – 2pm EST"],
    "store.address": "701 N. Brand Blvd, Suite 200, Glendale, CA 91203",
    # Placeholder account: keep bank transfer disabled until real details are set.
    "store.bank": {
        "accountName": "O2 Go Medical Supplies LLC",
        "bankName": "First National Commerce Bank",
        "accountNumber": "4059 1783 2260",
        "routingNumber": "021000021",
        "accountType": "Business Checking",
        "referenceNote": "Include your Order ID as the transfer memo/reference.",
        "enabled": False,
    },
    "checkout.shipping": {"freeThresholdCents": 0, "flatRateCents": 0, "label": "Free shipping"},
    "seo.defaults": {
        "titleSuffix": "O2 Go",
        "description": "Shop portable and home oxygen concentrators with free shipping, prescription support and expert guidance.",
    },
}
for key, value in store_settings.items():
    cur.execute(
        "INSERT INTO settings (`key`, `value`, updated_by) VALUES (%s, %s, 'seed') "
        "ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)",
        (key, json.dumps(value, ensure_ascii=False)),
    )
print("settings:", cur.rowcount)

# ---------------------------------------------------------------------------
# 2. Global FAQs (previously hardcoded)
# ---------------------------------------------------------------------------
faqs = [
    ("Do I need a prescription to order?",
     "Yes. Oxygen concentrators are prescription medical devices in the USA. You can place your order first and send your prescription afterwards — we'll help you every step."),
    ("How do I submit my prescription?",
     "Upload it at checkout, email it to us, or ask your doctor's office to fax it. Our team confirms receipt within one business day."),
    ("How long does verification take?",
     "Most prescriptions are verified within 1–2 business days once received."),
    ("When will my order ship?",
     "In-stock orders ship within 1 business day after prescription verification."),
    ("Can someone help me compare products?",
     "Absolutely. Call our oxygen specialists and we'll match a device to your flow needs, lifestyle and budget."),
    ("Are these devices FAA approved?",
     "Most portable models we carry are FAA-compliant for air travel. Each product page shows its status."),
]
cur.execute("DELETE FROM faqs WHERE product_slug IS NULL")
for pos, (question, answer) in enumerate(faqs):
    cur.execute(
        "INSERT INTO faqs (product_slug, question, answer, position, is_published) "
        "VALUES (NULL, %s, %s, %s, 1)",
        (question, answer, pos),
    )
print("faqs:", len(faqs))

# ---------------------------------------------------------------------------
# 3. Blog posts (previously hardcoded)
# ---------------------------------------------------------------------------
posts = [
    {
        "slug": "what-is-a-portable-oxygen-concentrator",
        "title": "What Is a Portable Oxygen Concentrator?",
        "category": "Oxygen Concentrators",
        "image": "/images/home-living.jpg",
        "excerpt": "How a POC works, who it's for, and how it compares to an oxygen tank.",
        "read_minutes": 6,
        "published_at": "2026-05-14 09:00:00",
    },
    {
        "slug": "flying-with-a-poc",
        "title": "Can You Travel on a Plane With a POC?",
        "category": "Travel & Lifestyle",
        "image": "/images/airport-travel.jpg",
        "excerpt": "FAA rules, battery planning and a pre-flight checklist for stress-free trips.",
        "read_minutes": 5,
        "published_at": "2026-05-02 09:00:00",
    },
    {
        "slug": "poc-battery-life",
        "title": "How Long Do POC Batteries Last?",
        "category": "Using Your POC",
        "image": "/images/accessories-flatlay.jpg",
        "excerpt": "Real-world runtimes, settings that drain power, and when to add a second battery.",
        "read_minutes": 4,
        "published_at": "2026-04-25 09:00:00",
    },
]
for post in posts:
    body = f"<p>{post['excerpt']}</p>"
    cur.execute(
        """INSERT INTO posts (slug, title, category, excerpt, body, image, read_minutes, status, published_at, seo_title, seo_description)
           VALUES (%s, %s, %s, %s, %s, %s, %s, 'published', %s, %s, %s)
           ON DUPLICATE KEY UPDATE title=VALUES(title), category=VALUES(category), excerpt=VALUES(excerpt),
             image=VALUES(image), read_minutes=VALUES(read_minutes), status='published', published_at=VALUES(published_at)""",
        (
            post["slug"],
            post["title"],
            post["category"],
            post["excerpt"],
            body,
            post["image"],
            post["read_minutes"],
            post["published_at"],
            post["title"],
            post["excerpt"],
        ),
    )
print("posts:", len(posts))

# ---------------------------------------------------------------------------
# 4. Site reviews (previously hardcoded; trusted, non-account reviews)
# ---------------------------------------------------------------------------
reviews = [
    ("Deborah M.", "Tampa, FL", "Light enough to take everywhere", "My Rove 4 goes with me to church, the store and my granddaughter's soccer games. The battery lasts all morning."),
    ("Robert K.", "Phoenix, AZ", "Fast delivery and honest advice", "A specialist called me back in ten minutes and helped me pick the right unit for my flow setting. No pressure at all."),
    ("Linda S.", "Columbus, OH", "Quieter than I expected", "I was worried about noise at night. This unit is quieter than my refrigerator and I sleep through the night."),
    ("James P.", "Denver, CO", "Flew with it, no problems", "I carried it on two flights with the extra battery. Airport staff knew the model and the paperwork was simple."),
    ("Patricia W.", "Charlotte, NC", "Great for my mom", "My mother is 82 and she learned the buttons in one afternoon. The carry bag makes it easy for her to move around."),
    ("Michael T.", "Sacramento, CA", "Prescription help was easy", "They walked me through the prescription upload and checked it the next morning. Shipping was free and quick."),
    ("Barbara H.", "Nashville, TN", "Good value for the price", "I compared four models on this site and picked the ARYA Go. It does everything I need for daily walks."),
    ("William D.", "Pittsburgh, PA", "Customer service that cares", "They replaced a faulty cable without questions and sent a new one in two days. That is why I stay with them."),
    ("Nancy R.", "Las Vegas, NV", "Perfect for travel", "One charge got me through a full day of sightseeing. The backpack leaves my hands free for my camera."),
]
cur.execute("DELETE FROM reviews WHERE user_id IS NULL AND product_slug IS NULL")
for name, city, title, body in reviews:
    cur.execute(
        """INSERT INTO reviews (user_id, product_slug, author_name, city, rating, title, body, status, is_verified, published_at)
           VALUES (NULL, NULL, %s, %s, 5, %s, %s, 'published', 1, CURRENT_TIMESTAMP)""",
        (name, city, title, body),
    )
print("reviews:", len(reviews))

# ---------------------------------------------------------------------------
# 5. CSV-driven catalog integrity
# ---------------------------------------------------------------------------
csv_path = Path(__file__).resolve().parent.parent / "OCS-Products-All.csv"
with csv_path.open(encoding="utf-8-sig", newline="") as fh:
    rows = list(csv.DictReader(fh))

# 5a. products: keep list_price (Regular) and sale_price (Sale) distinct
cur.execute("SELECT slug, sku FROM products")
by_sku = {r["sku"]: r["slug"] for r in cur.fetchall() if r["sku"]}
price_updates = 0
for row in rows:
    if row.get("Type") != "simple":
        continue
    slug = by_sku.get(row.get("SKU"))
    if not slug:
        continue
    regular = money(row.get("Regular price", ""))
    sale = money(row.get("Sale price", ""))
    if sale is not None:
        cur.execute(
            "UPDATE products SET price=%s, list_price=%s, sale_price=%s WHERE slug=%s",
            (sale, regular if regular and regular != sale else None, sale, slug),
        )
    elif regular is not None:
        cur.execute(
            "UPDATE products SET price=%s, list_price=%s, sale_price=NULL WHERE slug=%s",
            (regular, None, slug),
        )
    price_updates += 1
print("product price rows reviewed:", price_updates)

# 5b. accessories: honor CSV Published flag and drop the SKU=TEST junk row
cur.execute("SELECT id, name FROM accessories")
acc_by_name = {slugify(r["name"]): r["id"] for r in cur.fetchall()}
published_false = 0
seen_acc = set()
for row in rows:
    if row.get("Type") != "simple":
        continue
    cats = row.get("Categories") or ""
    if "Portable Oxygen Concentrators" in cats or "Home Oxygen Concentrators" in cats:
        continue
    acc_id = acc_by_name.get(slugify(row.get("Name", "")))
    if not acc_id:
        continue
    seen_acc.add(acc_id)
    published = (row.get("Published") or "1").strip() not in ("-1", "0", "")
    if not published:
        published_false += 1
    is_test = (row.get("SKU") or "").strip().upper() == "TEST"
    active = 1 if (published and not is_test) else 0
    cur.execute("UPDATE accessories SET is_published=%s WHERE id=%s", (active, acc_id))
print("accessories unpublished/hidden:", published_false)

# 5c. any accessory not represented in the CSV -> hide the TEST placeholder
if seen_acc:
    placeholders = ",".join(["%s"] * len(seen_acc))
    cur.execute(
        f"SELECT id FROM accessories WHERE id NOT IN ({placeholders})",
        tuple(seen_acc),
    )
else:
    cur.execute("SELECT id FROM accessories")
stale = [r["id"] for r in cur.fetchall()]
for acc_id in stale:
    cur.execute("UPDATE accessories SET is_published=0 WHERE id=%s", (acc_id,))
print("stale accessories hidden:", len(stale))

conn.commit()

for table in ["settings", "faqs", "posts", "reviews", "products", "accessories"]:
    cur.execute(f"SELECT COUNT(*) c FROM `{table}`")
    print(f"{table:14s}", cur.fetchone()["c"])
cur.execute("SELECT COUNT(*) c FROM accessories WHERE is_published=1")
print("published accessories:", cur.fetchone()["c"])
conn.close()
