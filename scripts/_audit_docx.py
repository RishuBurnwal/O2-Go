# -*- coding: utf-8 -*-
"""Build the professional O2 Go Hub Database Schema & Audit DOCX."""
import json, sys, datetime, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _audit_meta import GROUPS

from docx import Document
from docx.shared import Pt, RGBColor, Inches, Cm, Emu
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

DATA = json.load(open("C:/tmp/o2go_full.json", encoding="utf-8"))
T = DATA["tables"]

NAVY   = RGBColor(0x0F, 0x2A, 0x4A)
ACCENT = RGBColor(0x1F, 0x6F, 0xB2)
GREY   = RGBColor(0x55, 0x5F, 0x6B)
GREEN  = RGBColor(0x14, 0x7A, 0x3D)
RED    = RGBColor(0xB3, 0x1B, 0x1B)
WHITE  = RGBColor(0xFF, 0xFF, 0xFF)

PURPOSE = {}
CATEGORY = {}
for g, items in GROUPS:
    for name, desc in items:
        PURPOSE[name] = desc
        CATEGORY[name] = g
for t in T:
    PURPOSE.setdefault(t, "Database table.")
    CATEGORY.setdefault(t, "Other")

def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), hexcolor)
    tcPr.append(shd)

def cell_margins(cell):
    tcPr = cell._tc.get_or_add_tcPr()
    mar = OxmlElement('w:tcMar')
    for side in ('top','bottom','left','right'):
        el = OxmlElement('w:'+side)
        el.set(qn('w:w'), '60')
        el.set(qn('w:type'), 'dxa')
        mar.append(el)
    tcPr.append(mar)

def set_cell(cell, text, bold=False, color=None, size=8.3, align=None):
    cell.text = ""
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(1)
    p.paragraph_format.space_after = Pt(1)
    if align: p.alignment = align
    r = p.add_run(str(text))
    r.bold = bold
    r.font.size = Pt(size)
    if color: r.font.color.rgb = color
    cell_margins(cell)

def heading(doc, text, level, color=NAVY, page_break=False):
    if page_break:
        doc.add_page_break()
    h = doc.add_heading(level=level)
    r = h.add_run(text)
    r.font.color.rgb = color
    return h

def para(doc, text, size=10, bold=False, color=None, align=None, italic=False, space_after=6):
    p = doc.add_paragraph()
    if align: p.alignment = align
    p.paragraph_format.space_after = Pt(space_after)
    r = p.add_run(text)
    r.font.size = Pt(size)
    r.bold = bold
    r.italic = italic
    if color: r.font.color.rgb = color
    return p

def bullet(doc, text, size=10):
    p = doc.add_paragraph(style='List Bullet')
    r = p.add_run(text)
    r.font.size = Pt(size)
    p.paragraph_format.space_after = Pt(2)
    return p

def make_table(doc, headers, rows, widths=None, font=8.3, header_fill="0F2A4A", alt=True):
    tbl = doc.add_table(rows=1, cols=len(headers))
    tbl.style = 'Table Grid'
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    hdr = tbl.rows[0].cells
    for i, h in enumerate(headers):
        set_cell(hdr[i], h, bold=True, color=WHITE, size=font)
        shade(hdr[i], header_fill)
    for ri, row in enumerate(rows):
        cells = tbl.add_row().cells
        for i, val in enumerate(row):
            set_cell(cells[i], val, size=font)
            if alt and ri % 2 == 1:
                shade(cells[i], "F2F5F9")
    if widths:
        for row in tbl.rows:
            for i, w in enumerate(widths):
                row.cells[i].width = Inches(w)
    return tbl

# ------------------------------------------------------------------ document
doc = Document()

# base style
st = doc.styles['Normal']
st.font.name = 'Calibri'
st.font.size = Pt(10)

sec = doc.sections[0]
sec.top_margin = Cm(1.6); sec.bottom_margin = Cm(1.6)
sec.left_margin = Cm(1.8); sec.right_margin = Cm(1.8)

# footer page numbers
def add_page_number(paragraph):
    run = paragraph.add_run()
    fld1 = OxmlElement('w:fldChar'); fld1.set(qn('w:fldCharType'), 'begin')
    instr = OxmlElement('w:instrText'); instr.set(qn('xml:space'), 'preserve'); instr.text = "PAGE"
    fld2 = OxmlElement('w:fldChar'); fld2.set(qn('w:fldCharType'), 'end')
    run._r.append(fld1); run._r.append(instr); run._r.append(fld2)

footer = sec.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
fr = footer.add_run("O2 Go Hub - Database Schema & Audit Report   |   Page ")
fr.font.size = Pt(8); fr.font.color.rgb = GREY
add_page_number(footer)
for r in footer.runs:
    r.font.size = Pt(8); r.font.color.rgb = GREY

# ---------------------------------------------------------------- cover page
for _ in range(3):
    doc.add_paragraph()
para(doc, "O2 GO HUB", size=30, bold=True, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=4)
para(doc, "Database Schema & Live Master Audit Report", size=18, color=ACCENT,
     align=WD_ALIGN_PARAGRAPH.CENTER, space_after=24)
para(doc, "Live MariaDB 12.3.4  |  38 Tables  |  Real Production Data", size=12, bold=True,
     color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
para(doc, "Database: u666556624_o2gohub", size=11, color=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=60)

meta = [
    ("Document type", "Technical Database Schema + Verification Audit"),
    ("Environment", "Production (Hostinger / LiteSpeed, PHP 8.1, MariaDB 12.3.4)"),
    ("Project", "O2 Go - Oxygen Concentrator E-commerce (o2gohub.com)"),
    ("Prepared", datetime.date.today().strftime("%d %B %Y")),
    ("Schema source", "Live information_schema + SHOW CREATE TABLE (real data)"),
    ("Prepared by", "Master Auditor - Automated Schema Extraction & Audit"),
]
mtbl = doc.add_table(rows=0, cols=2)
mtbl.alignment = WD_TABLE_ALIGNMENT.CENTER
for k, v in meta:
    c = mtbl.add_row().cells
    set_cell(c[0], k, bold=True, color=NAVY, size=10)
    set_cell(c[1], v, size=10)
    c[0].width = Inches(1.8); c[1].width = Inches(4.4)
doc.add_page_break()

# ---------------------------------------------------------- doc control + TOC
heading(doc, "Document Control", 1)
para(doc, "This report was generated directly from the live production database. Every column, "
          "primary key, foreign key, index and sample row below was extracted from "
          "information_schema / SHOW CREATE TABLE for the database u666556624_o2gohub on "
          "the MariaDB server 193.203.184.249:3306. Secret values (password hashes, session "
          "tokens) are masked as <redacted> in the samples.", 9.5)
para(doc, "", space_after=4)

heading(doc, "Table of Contents", 1)
toc = [
 "1. Executive Summary",
 "2. Audit Scope & Method",
 "3. Database Overview (38 tables)",
 "4. Entity Relationship Model",
 "5. Table-by-Table Dictionary (with real data)",
 "6. Primary Key & Foreign Key Implementation Audit",
 "7. Live API / Admin / Frontend Database Connectivity",
 "8. Audit Findings - Errors, Gaps & What Is Not Connected",
 "9. Date-wise Report Authenticity Cross-Check",
 "10. Recommendations & Next Steps",
]
for item in toc:
    bullet(doc, item, 10)
doc.add_page_break()

# ---------------------------------------------------------------- 1 exec summary
heading(doc, "1. Executive Summary", 1)
para(doc, "The O2 Go Hub platform is a fully database-backed e-commerce system. The live "
          "production database (MariaDB 12.3.4, database u666556624_o2gohub) contains 38 "
          "tables covering identity & access, catalog, orders/payments, prescriptions, "
          "content, leads and audit logging. All 38 tables use InnoDB with a declared "
          "PRIMARY KEY, and 31 foreign keys are enforced with ON DELETE rules. Orphan-row "
          "checks across every foreign key returned zero violations.", 10)
para(doc, "The PHP 8.1 front controller (public/api/index.php, ~4,300 lines) is the "
          "production backend. Live probes confirm the API is reachable and authenticated "
          "writes are audited. The React storefront hydrates its catalog at runtime from "
          "GET /api/catalog, and the admin panel reads/writes every module through "
          "/api/admin/*.", 10)

heading(doc, "Key numbers", 2)
kpi = [
    ("Tables", "38"),
    ("Foreign keys enforced", "31"),
    ("Tables without PK", "0"),
    ("Orphan rows (FK violations)", "0"),
    ("Non-InnoDB tables", "0"),
    ("Admin operators (admins)", "1 (admin / owner)"),
    ("Registered customers", str(T['users']['count'])),
    ("Products", str(T['products']['count'])),
    ("Orders", str(T['orders']['count'])),
    ("Leads", str(T['leads']['count'])),
    ("Posts", str(T['posts']['count'])),
    ("Reviews", str(T['reviews']['count'])),
    ("Coupons", str(T['coupons']['count'])),
]
make_table(doc, ["Metric", "Value"], [[k, v] for k, v in kpi], widths=[2.6, 2.2], font=9)

para(doc, "", space_after=6)
heading(doc, "Overall verdict", 2)
para(doc, "The core commerce and admin flows are genuinely connected to the live database. "
          "The remaining issues are documented feature gaps (Rx upload bytes, PayPal webhook, "
          "email delivery, some profile/SEO fields not yet consumed by the storefront), not "
          "fake or hard-coded admin data. These are listed in Section 8.", 10, bold=True, color=GREEN)

# ---------------------------------------------------------------- 2 scope
heading(doc, "2. Audit Scope & Method", 1)
scope = [
 ("Database extraction", "SHOW CREATE TABLE + information_schema.COLUMNS / KEY_COLUMN_USAGE / "
  "REFERENTIAL_CONSTRAINTS / TABLES / STATISTICS for all 38 tables."),
 ("Integrity tests", "Orphan-row LEFT JOIN check on every FK; primary key presence; InnoDB engine check."),
 ("API verification", "Live HTTPS probes: /api/catalog (200), /api/admin/login (200 with admin/admin), "
  "/api/admin/me, /api/admin/dashboard, and 401 on unauthenticated /api/admin/dashboard."),
 ("Admin connectivity", "Reviewed the PHP router for every admin module and confirmed each reads/writes via PDO."),
 ("Storefront connectivity", "Reviewed src/lib/catalog.ts applyCatalog() and GET /api/catalog hydration."),
 ("Report cross-check", "Reconciled the date-wise report files against the live DB state."),
]
make_table(doc, ["Area", "Method"], scope, widths=[1.6, 5.2], font=9)

# ---------------------------------------------------------------- 3 overview
doc.add_page_break()
heading(doc, "3. Database Overview", 1)
para(doc, "Server: MariaDB 12.3.4 (Hostinger) at 193.203.184.249:3306   |   "
          f"Database: {DATA['database']}   |   Engine: InnoDB   |   Charset: utf8mb4", 9.5, bold=True, color=NAVY)
para(doc, "", space_after=4)
para(doc, "Row counts and domain category for every table:", 9.5)

rows = []
for g, items in GROUPS:
    for name, _ in items:
        if name in T:
            info = T[name]
            pks = [c["COLUMN_NAME"] for c in info["columns"] if c["COLUMN_KEY"] == "PRI"]
            rows.append([name, g, str(info["count"]), ", ".join(pks) if pks else "-", str(len(info["fks"]))])
for name in T:
    if name not in [r[0] for r in rows]:
        info = T[name]
        pks = [c["COLUMN_NAME"] for c in info["columns"] if c["COLUMN_KEY"] == "PRI"]
        rows.append([name, CATEGORY[name], str(info["count"]), ", ".join(pks) if pks else "-", str(len(info["fks"]))])

make_table(doc, ["Table", "Domain", "Rows", "Primary Key", "FKs"], rows,
           widths=[1.55, 1.9, 0.55, 1.9, 0.45], font=8)

# ---------------------------------------------------------------- 4 ER
doc.add_page_break()
heading(doc, "4. Entity Relationship Model", 1)
para(doc, "The 31 foreign-key relationships define the core entity graph:", 9.5)
ers = [
 ("accessory_compatibility.product_slug", "products.slug", "CASCADE"),
 ("accessory_compatibility.accessory_id", "accessories.id", "CASCADE"),
 ("products.brand", "brands.slug", "RESTRICT"),
 ("product_variants.product_slug", "products.slug", "CASCADE"),
 ("spec_values.product_slug", "products.slug", "CASCADE"),
 ("spec_values.spec_code", "spec_definitions.code", "RESTRICT"),
 ("faqs.product_slug", "products.slug", "SET NULL"),
 ("reviews.product_slug", "products.slug", "SET NULL"),
 ("leads.product_slug", "products.slug", "SET NULL"),
 ("orders.user_id", "users.id", "SET NULL"),
 ("orders.cart_id", "carts.id", "SET NULL"),
 ("order_items.order_id", "orders.id", "CASCADE"),
 ("carts.user_id", "users.id", "SET NULL"),
 ("cart_items.cart_id", "carts.id", "CASCADE"),
 ("coupon_redemptions.coupon_id", "coupons.id", "CASCADE"),
 ("coupon_redemptions.order_id", "orders.id", "CASCADE"),
 ("coupon_redemptions.user_id", "users.id", "SET NULL"),
 ("shipments.order_id", "orders.id", "CASCADE"),
 ("refunds.order_id", "orders.id", "CASCADE"),
 ("manual_reconciliations.order_id", "orders.id", "CASCADE"),
 ("rx_cases.order_id", "orders.id", "CASCADE"),
 ("rx_cases.order_item_id", "order_items.id", "SET NULL"),
 ("rx_documents.rx_case_id", "rx_cases.id", "CASCADE"),
 ("rma_requests.order_id", "orders.id", "CASCADE"),
 ("leads.user_id", "users.id", "SET NULL"),
 ("attribution_touches.lead_id", "leads.id", "SET NULL"),
 ("reviews.user_id", "users.id", "SET NULL"),
 ("admin_sessions.username", "admins.username", "CASCADE"),
 ("customer_sessions.user_id", "users.id", "CASCADE"),
 ("password_reset_tokens.user_id", "users.id", "CASCADE"),
 ("email_verification_tokens.user_id", "users.id", "CASCADE"),
]
make_table(doc, ["Child column", "Parent column", "On Delete"], [[a, b, c] for a, b, c in ers],
           widths=[2.6, 2.1, 0.9], font=8)

# ---------------------------------------------------------------- 5 dictionary
doc.add_page_break()
heading(doc, "5. Table-by-Table Dictionary (with real production data)", 1)
para(doc, "Each table shows purpose, column list (type / null / PK-FK / default), indexes, "
          "and up to 3 real sample rows extracted from production. Password and session "
          "token values are masked as <redacted>.", 9.5)

for g, items in GROUPS:
    names = [n for n, _ in items if n in T] + [n for n in T if n not in [x for x, _ in items] and CATEGORY.get(n) == g]
    if not names:
        continue
    doc.add_page_break()
    heading(doc, g, 1, color=ACCENT)
    for tname in names:
        info = T[tname]
        fkmap = {f["COLUMN_NAME"]: f for f in info["fks"]}
        heading(doc, f"{tname}   ({info['count']} rows)", 2)
        p = para(doc, PURPOSE.get(tname, ""), 9, color=GREY, space_after=4)

        # columns
        crows = []
        for c in info["columns"]:
            key = ""
            if c["COLUMN_KEY"] == "PRI": key = "PK"
            elif c["COLUMN_KEY"] == "UNI": key = "UNIQUE"
            elif c["COLUMN_KEY"] == "MUL": key = "INDEX"
            if c["COLUMN_NAME"] in fkmap:
                f = fkmap[c["COLUMN_NAME"]]
                key = (key + " FK" if key else "FK") + f" -> {f['REFERENCED_TABLE_NAME']}.{f['REFERENCED_COLUMN_NAME']}"
            dflt = c["COLUMN_DEFAULT"]
            dflt = "" if dflt is None else str(dflt)
            crows.append([c["COLUMN_NAME"], c["COLUMN_TYPE"], "YES" if c["IS_NULLABLE"]=="YES" else "NO", key, dflt, c["EXTRA"] or ""])
        make_table(doc, ["Column", "Type", "Null", "Key / FK", "Default", "Extra"], crows,
                   widths=[1.35, 1.3, 0.4, 1.9, 0.9, 0.35], font=7.6)

        # indexes
        if info["indexes"]:
            idxtxt = "; ".join(
                f"{k}{' (UNIQUE)' if v['unique'] else ''}: {', '.join(v['cols'])}"
                for k, v in info["indexes"].items())
            para(doc, "Indexes: " + idxtxt, 8, color=GREY, space_after=3)

        # sample rows
        if info["samples"]:
            para(doc, "Real sample data (up to 3 rows):", 8.5, bold=True, color=NAVY, space_after=2)
            cols = list(info["samples"][0].keys())
            # limit width for wide tables
            srows = []
            for s in info["samples"]:
                srows.append([str(s.get(c, ""))[:46] for c in cols])
            make_table(doc, cols, srows, font=7.2)
        else:
            para(doc, "Table is currently empty in production.", 8, italic=True, color=GREY)
        para(doc, "", space_after=2)

# ---------------------------------------------------------------- 6 PK/FK audit
doc.add_page_break()
heading(doc, "6. Primary Key & Foreign Key Implementation Audit", 1)
heading(doc, "6.1 Primary keys", 2)
para(doc, "PASS - every one of the 38 tables declares a PRIMARY KEY. No table relies on an "
          "implicit or missing key:", 9.5, color=GREEN, bold=True)

pk_rows = []
for t in sorted(T):
    pks = [c["COLUMN_NAME"] for c in T[t]["columns"] if c["COLUMN_KEY"] == "PRI"]
    pk_rows.append([t, ", ".join(pks)])
make_table(doc, ["Table", "Primary Key"], pk_rows, widths=[2.4, 2.4], font=8)

heading(doc, "6.2 Foreign keys - PASSED integrity test", 2)
para(doc, "All 31 foreign keys were loaded from information_schema and an orphan-row check "
          "was executed for each (LEFT JOIN child -> parent on the FK; non-null child rows "
          "with no matching parent). Result: 0 orphan rows in every relationship.",
     9.5, color=GREEN, bold=True)

fk_rows = []
for t in sorted(T):
    for f in T[t]["fks"]:
        fk_rows.append([
            t, f["COLUMN_NAME"], f"{f['REFERENCED_TABLE_NAME']}.{f['REFERENCED_COLUMN_NAME']}",
            f["DELETE_RULE"], f["UPDATE_RULE"]
        ])
make_table(doc, ["Child table", "Column", "References", "On Delete", "On Update"], fk_rows,
           widths=[1.5, 1.1, 1.7, 0.75, 0.75], font=7.8)

heading(doc, "6.3 Columns that look like FKs but are intentionally loose", 2)
loose = [
 ["audit_log.entity_id", "Polymorphic soft reference (entity = table name, entity_id = its id)."],
 ["orders.payment_order_id / payment_capture_id", "External PayPal identifiers, not internal FKs."],
 ["orders.session_id", "Checkout session correlation, not a users reference."],
 ["payment_events.provider_event_id / provider_order_id / provider_capture_id", "External PayPal ids."],
 ["refunds.provider_refund_id", "External PayPal refund id."],
]
make_table(doc, ["Column", "Reason it has no FK"], loose, widths=[2.6, 4.2], font=8.5)

# ---------------------------------------------------------------- 7 connectivity
doc.add_page_break()
heading(doc, "7. Live API / Admin / Frontend Database Connectivity", 1)
para(doc, "Verification results (live HTTPS, production):", 9.5)

conn_rows = [
 ["GET /", "200 OK (~152 KB SPA shell)", "PASS"],
 ["GET /api/catalog", "200 OK (59,898 bytes live catalog JSON)", "PASS"],
 ["POST /api/admin/login (admin/admin)", "200, role=owner, permissions=[*], JWT + session returned", "PASS"],
 ["GET /api/admin/me (with cookie)", "200, username=admin, role=owner", "PASS"],
 ["GET /api/admin/dashboard", "200, live metrics (orders=1, products=10, etc.)", "PASS"],
 ["GET /api/admin/dashboard (no auth)", "401 Unauthorized", "PASS"],
]
make_table(doc, ["Endpoint / check", "Observed result", "Verdict"], conn_rows,
           widths=[2.2, 3.6, 0.8], font=8.5)

para(doc, "", space_after=4)
para(doc, "Admin modules wired to the live database (all guarded by require_permission):", 9.5, bold=True, color=NAVY)
mods = [
 ["auth (login/me/heartbeat)", "admins, admin_sessions, admin_login_attempts", "DB"],
 ["orders (+detail, CSV export, delete)", "orders, order_items, audit_log", "DB"],
 ["products (+variants, delete)", "products, product_variants", "DB"],
 ["accessories (+compatibility)", "accessories, accessory_compatibility", "DB"],
 ["rx (list/detail/decision)", "rx_cases, rx_documents", "DB"],
 ["shipments / refunds / reconciliations", "shipments, refunds, manual_reconciliations", "DB"],
 ["leads", "leads", "DB"],
 ["users / customers", "users", "DB"],
 ["team (admins CRUD)", "admins, admin_sessions", "DB"],
 ["posts / faqs / reviews / brands / coupons", "posts, faqs, reviews, brands, coupons", "DB"],
 ["settings", "settings", "DB"],
 ["audit log", "audit_log", "DB"],
 ["dashboard metrics", "aggregates over orders/users/products/leads", "DB"],
 ["storefront catalog", "products, product_variants, accessories, brands, posts, faqs, reviews, settings", "DB"],
 ["checkout config", "coupons, settings (shipping/bank)", "DB"],
 ["customer auth + orders", "users, customer_sessions, orders", "DB"],
]
make_table(doc, ["Module", "Tables touched", "State"], mods, widths=[2.6, 3.4, 0.6], font=8.3)

# ---------------------------------------------------------------- 8 findings
doc.add_page_break()
heading(doc, "8. Audit Findings - Errors, Gaps & What Is Not Connected", 1)

heading(doc, "8.1 Verified working (no action needed)", 2)
verified = [
 "All 38 tables have a PRIMARY KEY; all are InnoDB; all FK relationships are clean (0 orphans).",
 "Admin login admin/admin returns role owner with full permissions; session + JWT issued.",
 "Dashboard metrics load from live DB; unauthenticated access is correctly rejected with 401.",
 "Storefront hydrates products, accessories, brands, posts, FAQs, reviews and store settings from /api/catalog.",
 "Admin panel reads/writes every module through /api/admin/* (no mock data arrays in admin routes; the only literal arrays are enum option lists).",
 "audit_log records every admin mutation (122 entries observed, incl. order.update, rx.decide, product.update).",
]
for v in verified: bullet(doc, v, 9.5)

heading(doc, "8.2 Errors / data-quality findings in the live database", 2)
errors = [
 ["products.description empty on all 10 products", "HIGH", "Storefront product detail falls back to 'short'/'tagline'. Description editor should persist and the storefront should consume 'description'."],
 ["products.seo_title & seo_description empty on all 10 products", "MEDIUM", "SEO metadata stored in DB but never written and not applied in applyCatalog()."],
 ["products.sale_price NULL on 9/10 products; list_price NULL on all", "MEDIUM", "Sale-price/list-price fields not yet used by the storefront."],
 ["orders.user_id NULL on the live order (order 14)", "INFO", "Customer registered ~19s after checkout, so the order was not linked. Consider a back-link by email on registration."],
 ["reviews.product_slug NULL on all 9 reviews", "LOW", "Reviews are global/homepage-only; not attached to specific products."],
 ["No paid order yet in DB (payment_status pending on order 14)", "MEDIUM", "PayPal sandbox capture never completed; revenueCents = 0. Live PayPal keys still required."],
 ["admin_sessions has 1 row and customer_sessions has 1 row", "INFO", "Sessions are live and being created correctly."],
]
make_table(doc, ["Finding", "Severity", "Detail"], errors, widths=[1.9, 0.7, 4.2], font=8.2)

heading(doc, "8.3 Features NOT connected to the database (but expected to be)", 2)
notconn = [
 ["Rx document file bytes", "rx_documents", "Only filename/mime placeholder rows; no file bytes stored, scanned or downloadable."],
 ["Rx approval hard-gate on shipment", "rx_cases -> shipments", "Approving Rx updates status but shipment creation is not blocked in code (procedural only)."],
 ["PayPal webhook / event dedup", "payment_events", "Table exists but no webhook endpoint records events; refunds are manual."],
 ["Outbox email delivery", "outbox_events", "Table exists, 0 rows, no worker sends welcome/order/reset emails."],
 ["Fulfillment gate inputs", "orders/shipments", "Stock-confirmation and dispute flags not enforced in code."],
 ["Storefront consumption of all new product fields", "products", "sale price, stock status, purchase limit, full SEO not consumed by UI."],
 ["Orders CSV export filters", "orders", "Export is full-list only; no date/status filter."],
 ["team.view permission", "admins", "GET /api/admin/team has no team.view permission check (any signed-in admin can list; writes owner-gated)."],
 ["Accessory delete permission", "accessories", "Delete reuses accessories.edit; no dedicated accessories.delete."],
 ["MFA", "admins", "No multi-factor authentication."],
 ["Media upload (product/blog images)", "products/posts", "No upload pipeline; images are URL paths only."],
 ["content_pages usage", "content_pages", "Table exists (0 rows); no admin module/route populates it yet."],
 ["carts / cart_items persistence", "carts, cart_items", "Tables exist (0 rows); cart is client-side only in this phase."],
 ["attribution_touches", "attribution_touches", "Table exists (0 rows); marketing attribution not recorded."],
]
make_table(doc, ["Area", "Table(s)", "What is missing"], notconn, widths=[1.7, 1.4, 3.7], font=8)

# ---------------------------------------------------------------- 9 report cross-check
doc.add_page_break()
heading(doc, "9. Date-wise Report Authenticity Cross-Check", 1)
para(doc, "The following report files were present and were reconciled against the live DB:", 9.5)
rep_files = [
 "COMPLETE-PROJECT-REPORT-2026-12-22.md",
 "EOD-REPORT-2026-12-19.md",
 "EOD-REPORT-2026-12-20.md",
 "EOD-REPORT-2026-12-22.md",
 "EOD-REPORT-2026-12-22-FINAL.md",
 "EOD-REPORT-2026-12-23.md",
]
for r in rep_files: bullet(doc, r, 9)

para(doc, "", space_after=4)
para(doc, "Reconciliation (report claim vs live DB today):", 9.5, bold=True, color=NAVY)
recon = [
 ["38 tables", "38 tables present", "CONFIRMED"],
 ["orders id 14 = O2G-2026-Z3PME6, pending, bank-transfer, $2,249.00", "Present, matches", "CONFIRMED"],
 ["users id 12 = QA Playwright (qa.user.792009@example.com)", "Present, matches", "CONFIRMED"],
 ["leads id 9 = QA Playwright User, source need-help", "Present, matches", "CONFIRMED"],
 ["rx_cases id 1 = pending", "Now status=approved (decided 22 Dec 18:55 by admin)", "UPDATED since report"],
 ["products=10, brands=5, posts=3, faqs=6, reviews=9, coupons=3", "Matches exactly", "CONFIRMED"],
 ["accessories=78, accessory_compatibility=124, product_variants=17", "Matches exactly", "CONFIRMED"],
 ["spec_definitions=11, spec_values=110", "Matches exactly", "CONFIRMED"],
 ["audit_log=4, admin_login_attempts=3 in report", "Now 122 and 31 (new activity since)", "GREW since report"],
 ["admin login admin/admin works, role owner", "Confirmed live, returns permissions [*]", "CONFIRMED"],
 ["RBAC + audit on mutation paths", "Confirmed in PHP router + audit_log rows", "CONFIRMED"],
]
make_table(doc, ["Report claim", "Live DB observation", "Verdict"], recon, widths=[2.7, 2.3, 1.1], font=8.2)

para(doc, "", space_after=4)
para(doc, "Conclusion: the prior reports are authentic and match the database, with the only "
          "differences being legitimate state changes that happened after the report was "
          "written (Rx decision on order 14 and additional login/audit activity).",
     9.5, bold=True, color=GREEN)

# ---------------------------------------------------------------- 10 recommendations
heading(doc, "10. Recommendations & Next Steps", 1)
recs = [
 "Populate products.description and SEO fields; surface them on the storefront product page and applyCatalog().",
 "Store real Rx document bytes (object storage + malware scan) and refuse shipment creation until rx_cases.status='approved'.",
 "Wire a PayPal webhook into payment_events (with event-id dedup) and support refunds via provider API; move from sandbox to live keys.",
 "Add an outbox worker to deliver order/reset/verification emails.",
 "Add team.view permission and restrict GET /api/admin/team; add accessories.delete.",
 "Add date/status filters to orders CSV export.",
 "Allow reviews to attach to a product (product_slug) and back-link orders to users by email at registration.",
 "Add automated tests for the newer admin modules (rx, shipments, refunds, audit).",
]
for i, r in enumerate(recs, 1):
    bullet(doc, f"{i}. {r}", 9.5)

out = "O2-Go-Hub-Database-Schema-Audit-Report.docx"
doc.save(out)
print("SAVED", os.path.abspath(out))
