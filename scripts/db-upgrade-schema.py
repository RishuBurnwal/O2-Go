"""Upgrade the live MariaDB schema to match db/schema.sql.

Safe to re-run:
  1. CREATE TABLE IF NOT EXISTS for every table in db/schema.sql
  2. Guarded ALTERs for columns/indexes/constraints missing on existing tables
  3. Data normalization (empty string -> NULL) before adding UNIQUE/FK
  4. Records applied versions in schema_migrations
"""
import os
import sys

from _db_env import db_config

sys.stdout.reconfigure(encoding="utf-8")

import pymysql

DB = db_config()
CONN = pymysql.connect(
    host=DB["host"],
    port=DB["port"],
    user=DB["user"],
    password=DB["password"],
    database=DB["database"],
    connect_timeout=25,
    charset="utf8mb4",
)
CUR = CONN.cursor()
CUR.execute("SET time_zone = '+00:00'")

APPLIED = []


def q(sql, *args):
    CUR.execute(sql, args or None)


def table_exists(table):
    q(
        "SELECT COUNT(*) FROM information_schema.TABLES "
        "WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=%s",
        table,
    )
    return CUR.fetchone()[0] > 0


def column_info(table, column):
    q(
        "SELECT IS_NULLABLE, COLUMN_DEFAULT, COLUMN_TYPE FROM information_schema.COLUMNS "
        "WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=%s AND COLUMN_NAME=%s",
        table,
        column,
    )
    return CUR.fetchone()


def index_exists(table, name):
    q(
        "SELECT COUNT(*) FROM information_schema.STATISTICS "
        "WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=%s AND INDEX_NAME=%s",
        table,
        name,
    )
    return CUR.fetchone()[0] > 0


def constraint_exists(table, name):
    q(
        "SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS "
        "WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME=%s AND CONSTRAINT_NAME=%s",
        table,
        name,
    )
    return CUR.fetchone()[0] > 0


def exec_ddl(sql, reapply=False):
    try:
        CUR.execute(sql)
        CONN.commit()
        return True
    except Exception as e:
        CONN.rollback()
        print(f"  ERR: {e}\n    {sql[:220]}")
        if not reapply:
            raise
        return False


def add_column(table, column, ddl):
    if column_info(table, column):
        return False
    exec_ddl(f"ALTER TABLE `{table}` ADD COLUMN `{column}` {ddl}")
    print(f"  + {table}.{column}")
    return True


def modify_column(table, column, ddl):
    info = column_info(table, column)
    if not info:
        return False
    # Normalize empty strings first so NOT NULL -> NULL / UNIQUE / FK are safe.
    if info[0] == "NO" and "NULL" in ddl and "NOT NULL" not in ddl:
        exec_ddl(f"UPDATE `{table}` SET `{column}` = NULL WHERE `{column}` = ''", reapply=True)
    exec_ddl(f"ALTER TABLE `{table}` MODIFY COLUMN `{column}` {ddl}")
    print(f"  ~ {table}.{column} -> {ddl}")
    return True


def add_index(table, name, cols, unique=False):
    if index_exists(table, name):
        return False
    kind = "UNIQUE KEY" if unique else "KEY"
    exec_ddl(f"ALTER TABLE `{table}` ADD {kind} `{name}` ({cols})")
    print(f"  + index {table}.{name}")
    return True


def drop_index(table, name):
    if not index_exists(table, name):
        return False
    exec_ddl(f"ALTER TABLE `{table}` DROP INDEX `{name}`")
    print(f"  - index {table}.{name}")
    return True


def add_fk(table, name, column, ref_table, ref_column, on_delete="SET NULL", on_update="CASCADE"):
    if constraint_exists(table, name):
        return False
    exec_ddl(
        f"ALTER TABLE `{table}` ADD CONSTRAINT `{name}` FOREIGN KEY (`{column}`) "
        f"REFERENCES `{ref_table}` (`{ref_column}`) ON DELETE {on_delete} ON UPDATE {on_update}",
        reapply=True,
    )
    print(f"  + FK {table}.{name}")
    return True


def add_check(table, name, expr):
    if constraint_exists(table, name):
        return False
    exec_ddl(f"ALTER TABLE `{table}` ADD CONSTRAINT `{name}` CHECK ({expr})", reapply=True)
    print(f"  + CHECK {table}.{name}")
    return True


# ---------------------------------------------------------------------------
# 1. Create every table declared in db/schema.sql (idempotent CREATE IF NOT EXISTS)
# ---------------------------------------------------------------------------
with open("db/schema.sql", encoding="utf-8") as fh:
    raw = fh.read()

lines = [ln for ln in raw.splitlines() if not ln.lstrip().startswith("--")]
stmts = [
    s.strip()
    for s in "\n".join(lines).split(";")
    if s.strip() and not s.strip().upper().startswith("SET ")
]
created_sql = 0
for stmt in stmts:
    CUR.execute(stmt)
    created_sql += 1
CONN.commit()
q("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()")
print(f"schema.sql statements executed: {created_sql}; tables now: {CUR.fetchone()[0]}")

# ---------------------------------------------------------------------------
# 2. Guarded additive upgrades for tables that already existed live
# ---------------------------------------------------------------------------
print("columns:")
for table, column, ddl in [
    ("users", "last_login_at", "DATETIME NULL"),
    ("users", "failed_login_count", "INT UNSIGNED NOT NULL DEFAULT 0"),
    ("users", "locked_until", "DATETIME NULL"),
    ("admins", "last_login_at", "DATETIME NULL"),
    ("admins", "failed_login_count", "INT UNSIGNED NOT NULL DEFAULT 0"),
    ("admins", "locked_until", "DATETIME NULL"),
    ("orders", "user_id", "INT UNSIGNED NULL"),
    ("orders", "cart_id", "INT UNSIGNED NULL"),
    ("orders", "session_id", "VARCHAR(64) NOT NULL DEFAULT ''"),
    ("orders", "currency", "CHAR(3) NOT NULL DEFAULT 'USD'"),
    ("orders", "cancelled_at", "DATETIME NULL"),
    ("carts", "user_id", "INT UNSIGNED NULL"),
    ("leads", "user_id", "INT UNSIGNED NULL"),
    ("reviews", "user_id", "INT UNSIGNED NULL"),
    ("reviews", "city", "VARCHAR(120) NOT NULL DEFAULT ''"),
    ("reviews", "is_verified", "TINYINT(1) NOT NULL DEFAULT 0"),
    ("reviews", "updated_at", "DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)"),
    ("cart_items", "updated_at", "DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)"),
]:
    add_column(table, column, ddl)

print("nullability normalization:")
for table, column, ddl in [
    ("products", "sku", "VARCHAR(64) NULL DEFAULT NULL"),
    ("product_variants", "sku", "VARCHAR(64) NULL DEFAULT NULL"),
    ("reviews", "product_slug", "VARCHAR(120) NULL DEFAULT NULL"),
    ("leads", "product_slug", "VARCHAR(120) NULL DEFAULT NULL"),
    ("manual_reconciliations", "bank_reference", "VARCHAR(120) NULL DEFAULT NULL"),
    ("refunds", "provider_refund_id", "VARCHAR(120) NULL DEFAULT NULL"),
    ("shipments", "tracking_number", "VARCHAR(120) NULL DEFAULT NULL"),
]:
    modify_column(table, column, ddl)

print("indexes:")
drop_index("products", "ix_products_sku")
for table, name, cols, unique in [
    ("products", "uk_products_sku", "`sku`", True),
    ("product_variants", "ix_variants_sku", "`sku`", False),
    ("carts", "ix_carts_user", "`user_id`", False),
    ("carts", "ix_carts_expires", "`expires_at`", False),
    ("orders", "ix_orders_user", "`user_id`", False),
    ("orders", "ix_orders_cart", "`cart_id`", False),
    ("orders", "ix_orders_session", "`session_id`", False),
    ("orders", "ix_orders_coupon", "`coupon_code`", False),
    ("leads", "ix_leads_user", "`user_id`", False),
    ("leads", "ix_leads_order", "`linked_order_reference`", False),
    ("reviews", "ix_reviews_user", "`user_id`", False),
    ("order_items", "ix_order_items_ref", "`kind`, `ref`", False),
    ("cart_items", "uk_cart_item", "`cart_id`, `kind`, `ref`", True),
    ("rx_cases", "ix_rx_cases_item", "`order_item_id`", False),
]:
    add_index(table, name, cols, unique)

print("foreign keys / checks:")
for args in [
    ("carts", "fk_carts_user", "user_id", "users", "id", "SET NULL", "CASCADE"),
    ("orders", "fk_orders_user", "user_id", "users", "id", "SET NULL", "CASCADE"),
    ("orders", "fk_orders_cart", "cart_id", "carts", "id", "SET NULL", "CASCADE"),
    ("leads", "fk_leads_user", "user_id", "users", "id", "SET NULL", "CASCADE"),
    ("leads", "fk_leads_product", "product_slug", "products", "slug", "SET NULL", "CASCADE"),
    ("reviews", "fk_reviews_user", "user_id", "users", "id", "SET NULL", "CASCADE"),
    ("reviews", "fk_reviews_product", "product_slug", "products", "slug", "SET NULL", "CASCADE"),
    ("rx_cases", "fk_rx_cases_item", "order_item_id", "order_items", "id", "SET NULL", "CASCADE"),
    ("attribution_touches", "fk_attr_lead", "lead_id", "leads", "id", "SET NULL", "CASCADE"),
]:
    add_fk(*args)

add_check("reviews", "chk_reviews_rating", "rating BETWEEN 1 AND 5")

# ---------------------------------------------------------------------------
# 3. Record migration versions
# ---------------------------------------------------------------------------
for version in [
    "2026-12-18-accounts-sessions",
    "2026-12-18-content-faqs-posts",
    "2026-12-18-orders-linkage-coupons",
    "2026-12-18-integrity-checks",
]:
    CUR.execute(
        "INSERT IGNORE INTO schema_migrations (version) VALUES (%s)",
        (version,),
    )
CONN.commit()

q("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()")
print("total tables:", CUR.fetchone()[0])
q("SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='FOREIGN KEY'")
print("foreign keys:", CUR.fetchone()[0])
q("SELECT version FROM schema_migrations ORDER BY version")
print("migrations:", [r[0] for r in CUR.fetchall()])
CONN.close()
