"""
Generate a complete, as-is snapshot of the remote MariaDB database into db/:
  db/schema-snapshot.sql  — SHOW CREATE TABLE for every table, in FK order
  db/schema-snapshot.md   — readable schema reference with columns, types, FKs, indexes, row counts
  db/erd.mermaid          — Mermaid ER diagram
  db/database-visualizer.html — single-file interactive schema + data browser (no CDN)

Run:  C:\\Python315\\python.exe scripts/db-dump-schema.py
"""
import html, json, os, sys
from _db_env import db_config
import pymysql

sys.stdout.reconfigure(encoding="utf-8")

DB = db_config()
HOST, PORT, USER, PASSWORD, DATABASE = DB["host"], DB["port"], DB["user"], DB["password"], DB["database"]

conn = pymysql.connect(host=HOST, port=PORT, user=USER, password=PASSWORD, database=DATABASE,
                       connect_timeout=25, charset="utf8mb4")
cur = conn.cursor(pymysql.cursors.DictCursor)

cur.execute("""SELECT TABLE_NAME, TABLE_COMMENT, ENGINE, TABLE_COLLATION, TABLE_ROWS
               FROM information_schema.TABLES WHERE TABLE_SCHEMA=%s ORDER BY TABLE_NAME""", (DATABASE,))
table_meta = {r["TABLE_NAME"]: r for r in cur.fetchall()}
tables = list(table_meta.keys())

cur.execute("""SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY, COLUMN_DEFAULT,
                      EXTRA, COLUMN_COMMENT
               FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=%s
               ORDER BY TABLE_NAME, ORDINAL_POSITION""", (DATABASE,))
columns = {}
for r in cur.fetchall():
    columns.setdefault(r["TABLE_NAME"], []).append(r)

cur.execute("""SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS cols
               FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=%s
               GROUP BY TABLE_NAME, INDEX_NAME, NON_UNIQUE
               ORDER BY TABLE_NAME, INDEX_NAME""", (DATABASE,))
indexes = {}
for r in cur.fetchall():
    indexes.setdefault(r["TABLE_NAME"], []).append(r)

cur.execute("""SELECT TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME, CONSTRAINT_NAME
               FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=%s AND REFERENCED_TABLE_NAME IS NOT NULL
               ORDER BY TABLE_NAME, CONSTRAINT_NAME""", (DATABASE,))
fks = {}
for r in cur.fetchall():
    fks.setdefault(r["TABLE_NAME"], []).append(r)

# Row counts + sample data (first 5 rows per non-empty table)
row_counts, samples = {}, {}
cur.execute("SET SESSION group_concat_max_len = 1000000")
for t in tables:
    cur.execute(f"SELECT COUNT(*) AS c FROM `{t}`")
    row_counts[t] = cur.fetchone()["c"]
    if row_counts[t] > 0:
        cur.execute(f"SELECT * FROM `{t}` LIMIT 5")
        samples[t] = cur.fetchall()

# ---------------- 1. full SQL snapshot ----------------
import datetime
stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
os.makedirs("db", exist_ok=True)
sql_lines = [
    "-- ============================================================================",
    "-- O2 Go Hub — complete MariaDB schema snapshot (as-is)",
    f"-- database: {DATABASE}",
    f"-- generated: {stamp}",
    f"-- tables: {len(tables)}",
    "-- ============================================================================",
    "SET NAMES utf8mb4;",
    "",
]
for t in tables:
    cur.execute(f"SHOW CREATE TABLE `{t}`")
    row = cur.fetchone()
    ddl = row["Create Table"]
    sql_lines.append(f"-- {t}  ({row_counts[t]} rows)")
    sql_lines.append(ddl + ";\n")
with open("db/schema-snapshot.sql", "w", encoding="utf-8") as f:
    f.write("\n".join(sql_lines))

# ---------------- 2. readable markdown ----------------
md = [
    "# O2 Go Hub — Database Schema (as-is)",
    "",
    f"- Database: `{DATABASE}` (MariaDB, Hostinger)",
    f"- Snapshot: {stamp}",
    f"- Tables: {len(tables)}",
    f"- ERD: `db/erd.mermaid`  •  Visualizer: `db/database-visualizer.html`  •  SQL: `db/schema-snapshot.sql`",
    "",
    "## Tables",
    "",
    "| Table | Rows | Columns | FKs |",
    "|---|---:|---:|---:|",
]
for t in tables:
    md.append(f"| `{t}` | {row_counts[t]} | {len(columns[t])} | {len(fks.get(t, []))} |")
md += ["", "## Columns + keys", ""]
for t in tables:
    md.append(f"### `{t}` ({row_counts[t]} rows)")
    md.append("")
    md.append("| Column | Type | Null | Key | Default | Extra |")
    md.append("|---|---|---|---|---|---|")
    for c in columns[t]:
        default = "NULL" if c["COLUMN_DEFAULT"] is None else str(c["COLUMN_DEFAULT"])
        md.append(
            f"| `{c['COLUMN_NAME']}` | `{c['COLUMN_TYPE']}` | {c['IS_NULLABLE']} | {c['COLUMN_KEY']} | {default} | {c['EXTRA']} |"
        )
    if indexes.get(t):
        md.append("")
        md.append("**Indexes:** " + ", ".join(
            f"`{i['INDEX_NAME']}` ({i['cols']}){' [UNIQUE]' if not i['NON_UNIQUE'] else ''}" for i in indexes[t]
        ))
    if fks.get(t):
        md.append("")
        md.append("**Foreign keys:** " + ", ".join(
            f"`{fk['COLUMN_NAME']}` → `{fk['REFERENCED_TABLE_NAME']}.{fk['REFERENCED_COLUMN_NAME']}`" for fk in fks[t]
        ))
    md.append("")
with open("db/schema-snapshot.md", "w", encoding="utf-8") as f:
    f.write("\n".join(md))

# ---------------- 3. mermaid ERD ----------------
mm = ["erDiagram"]
for t in tables:
    mm.append(f"  {t} {{")
    for c in columns[t]:
        key = " PK" if c["COLUMN_KEY"] == "PRI" else (" FK" if c["COLUMN_KEY"] == "MUL" else "")
        mm.append(f"    {c['COLUMN_NAME'].replace(' ', '_')} {c['COLUMN_TYPE'].split('(')[0].upper()}{key}")
    mm.append("  }")
for t in tables:
    for fk in fks.get(t, []):
        mm.append(f"  {fk['REFERENCED_TABLE_NAME']} ||--o{{ {t} : \"{fk['COLUMN_NAME']}\"")
with open("db/erd.mermaid", "w", encoding="utf-8") as f:
    f.write("\n".join(mm) + "\n")

# ---------------- 4. single-file interactive visualizer ----------------
schema_json = {
    "database": DATABASE,
    "generatedAt": stamp,
    "tables": [
        {
            "name": t,
            "rows": row_counts[t],
            "columns": [
                {"name": c["COLUMN_NAME"], "type": c["COLUMN_TYPE"],
                 "null": c["IS_NULLABLE"], "key": c["COLUMN_KEY"],
                 "default": None if c["COLUMN_DEFAULT"] is None else str(c["COLUMN_DEFAULT"]),
                 "extra": c["EXTRA"]}
                for c in columns[t]
            ],
            "indexes": [{"name": i["INDEX_NAME"], "cols": i["cols"], "unique": not i["NON_UNIQUE"]}
                        for i in indexes.get(t, [])],
            "foreignKeys": [{"column": fk["COLUMN_NAME"], "refTable": fk["REFERENCED_TABLE_NAME"],
                             "refColumn": fk["REFERENCED_COLUMN_NAME"]} for fk in fks.get(t, [])],
            "sample": samples.get(t, []),
        }
        for t in tables
    ],
}

# Serialize safely for inline script (escape </script>)
schema_js = json.dumps(schema_json, ensure_ascii=False, default=str).replace("</", "<\\/")

HTML = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>O2 Go Hub — Database Visualizer</title>
<style>
  :root { --bg:#0b1220; --panel:#121c31; --panel2:#18243d; --border:#25334f; --text:#e6edf7;
          --muted:#8ea3c3; --accent:#33c38b; --accent2:#4d9dff; --warn:#f4b942; --danger:#f06b6b; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif; background:var(--bg); color:var(--text); font-size:14px; }
  header { padding:16px 20px; border-bottom:1px solid var(--border); display:flex; gap:16px; align-items:baseline; flex-wrap:wrap; }
  header h1 { font-size:18px; margin:0; }
  header .meta { color:var(--muted); font-size:12px; }
  .wrap { display:grid; grid-template-columns: 280px 1fr; height: calc(100vh - 62px); }
  aside { border-right:1px solid var(--border); overflow-y:auto; padding:12px; }
  aside input { width:100%; padding:8px 10px; border-radius:8px; border:1px solid var(--border); background:var(--panel); color:var(--text); margin-bottom:10px; }
  .tbl-link { display:flex; justify-content:space-between; gap:8px; padding:7px 9px; border-radius:7px; cursor:pointer; color:var(--text); text-decoration:none; }
  .tbl-link:hover { background:var(--panel2); }
  .tbl-link.active { background:var(--panel2); outline:1px solid var(--accent2); }
  .tbl-link .cnt { color:var(--muted); font-size:12px; font-variant-numeric: tabular-nums; }
  main { overflow-y:auto; padding:18px 22px; }
  h2 { margin:0 0 4px; font-size:20px; }
  .badges { display:flex; gap:8px; flex-wrap:wrap; margin:10px 0 16px; }
  .badge { padding:3px 9px; border-radius:999px; border:1px solid var(--border); font-size:12px; color:var(--muted); }
  .badge b { color:var(--text); }
  table { border-collapse:collapse; width:100%; margin:8px 0 20px; font-size:13px; }
  th, td { text-align:left; padding:7px 9px; border-bottom:1px solid var(--border); vertical-align:top; }
  th { color:var(--muted); font-weight:600; font-size:12px; text-transform:uppercase; letter-spacing:0.04em; white-space:nowrap; }
  tr:hover td { background: var(--panel); }
  .type { color:var(--accent2); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size:12px; }
  .pk { color:var(--warn); font-weight:700; }
  .fk { color:var(--accent); font-weight:700; }
  .muted { color:var(--muted); }
  .section { margin-top:22px; }
  .section h3 { font-size:13px; text-transform:uppercase; letter-spacing:0.06em; color:var(--muted); margin:0 0 8px; }
  .pill { display:inline-block; padding:1px 7px; border-radius:6px; background:var(--panel2); border:1px solid var(--border); font-size:12px; margin:2px 4px 2px 0; }
  .sample-scroll { overflow-x:auto; border:1px solid var(--border); border-radius:10px; }
  .sample-scroll table { margin:0; }
  .sample-scroll td { max-width:280px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--muted); }
  .overview { display:grid; grid-template-columns:repeat(auto-fill,minmax(190px,1fr)); gap:10px; margin-top:14px; }
  .card { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; cursor:pointer; }
  .card:hover { border-color:var(--accent2); }
  .card h4 { margin:0 0 4px; font-size:14px; }
  .card p { margin:0; color:var(--muted); font-size:12px; }
  @media (max-width: 780px) { .wrap { grid-template-columns: 1fr; height:auto; } aside { border-right:none; border-bottom:1px solid var(--border); max-height: 220px; } }
</style>
</head>
<body>
<header>
  <h1>O2 Go Hub — Database Visualizer</h1>
  <span class="meta" id="meta"></span>
</header>
<div class="wrap">
  <aside>
    <input id="filter" placeholder="Filter tables…" />
    <div id="table-list"></div>
  </aside>
  <main id="main"></main>
</div>
<script>
const SCHEMA = __SCHEMA_JSON__;
const el = (id) => document.getElementById(id);
document.getElementById('meta').textContent = `${SCHEMA.database} • ${SCHEMA.tables.length} tables • snapshot ${SCHEMA.generatedAt}`;
let active = null;

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function renderList() {
  const q = el('filter').value.trim().toLowerCase();
  const list = el('table-list');
  list.innerHTML = SCHEMA.tables
    .filter(t => t.name.toLowerCase().includes(q))
    .map(t => `<a class="tbl-link ${active===t.name?'active':''}" data-table="${esc(t.name)}">
        <span>${esc(t.name)}</span><span class="cnt">${t.rows}</span></a>`).join('');
  list.querySelectorAll('.tbl-link').forEach(a => a.addEventListener('click', () => { active = a.dataset.table; renderList(); renderTable(); }));
}

function renderOverview() {
  el('main').innerHTML = `<h2>Schema overview</h2>
    <p class="muted">Click a table or card to inspect columns, keys, foreign keys and sample rows. <b>${SCHEMA.tables.length}</b> tables, <b>${SCHEMA.tables.reduce((s,t)=>s+t.rows,0)}</b> total rows.</p>
    <div class="overview">${SCHEMA.tables.map(t => `<div class="card" data-table="${esc(t.name)}">
      <h4>${esc(t.name)}</h4><p>${t.rows} rows • ${t.columns.length} cols${t.foreignKeys.length ? ' • '+t.foreignKeys.length+' FKs' : ''}</p></div>`).join('')}</div>`;
  el('main').querySelectorAll('.card').forEach(c => c.addEventListener('click', () => { active = c.dataset.table; renderList(); renderTable(); }));
}

function renderTable() {
  const t = SCHEMA.tables.find(x => x.name === active);
  if (!t) { renderOverview(); return; }
  const fks = new Map(t.foreignKeys.map(fk => [fk.column, fk]));
  let html = `<h2>${esc(t.name)}</h2>
    <div class="badges"><span class="badge">rows <b>${t.rows}</b></span><span class="badge">cols <b>${t.columns.length}</b></span><span class="badge">fks <b>${t.foreignKeys.length}</b></span></div>
    <div class="section"><h3>Columns</h3><table><thead><tr><th>#</th><th>Name</th><th>Type</th><th>Null</th><th>Default</th><th>Extra</th><th>Ref</th></tr></thead><tbody>`;
  t.columns.forEach((c, i) => {
    const pk = c.key === 'PRI', fk = fks.get(c.name);
    html += `<tr><td class="muted">${i+1}</td><td>${pk?'<span class="pk">PK</span> ':''}${fk && !pk?'<span class="fk">FK</span> ':''}<b>${esc(c.name)}</b></td>
      <td class="type">${esc(c.type)}</td><td>${c.null === 'YES' ? 'yes' : 'no'}</td>
      <td class="type">${c.default === null ? '<span class="muted">NULL</span>' : esc(c.default)}</td>
      <td class="muted">${esc(c.extra)}</td>
      <td>${fk ? `<span class="fk">${esc(fk.refTable)}.${esc(fk.refColumn)}</span>` : ''}</td></tr>`;
  });
  html += `</tbody></table></div>`;
  if (t.indexes.length) {
    html += `<div class="section"><h3>Indexes</h3>${t.indexes.map(i => `<span class="pill"><b>${esc(i.name)}</b> (${esc(i.cols)})${i.unique?' · unique':''}</span>`).join('')}</div>`;
  }
  if (t.foreignKeys.length) {
    html += `<div class="section"><h3>Foreign keys</h3>${t.foreignKeys.map(fk => `<span class="pill"><b>${esc(fk.column)}</b> → ${esc(fk.refTable)}.${esc(fk.refColumn)}</span>`).join('')}</div>`;
  }
  html += `<div class="section"><h3>Sample rows (first ${t.sample.length})</h3>`;
  if (!t.sample.length) html += `<p class="muted">Table is empty.</p>`;
  else {
    const cols = Object.keys(t.sample[0]);
    html += `<div class="sample-scroll"><table><thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>` +
      t.sample.map(r => `<tr>${cols.map(c => `<td title="${esc(typeof r[c] === 'object' && r[c] !== null ? JSON.stringify(r[c]) : r[c])}">${esc(typeof r[c] === 'object' && r[c] !== null ? JSON.stringify(r[c]) : r[c])}</td>`).join('')}</tr>`).join('') +
      `</tbody></table></div>`;
  }
  html += `</div>`;
  el('main').innerHTML = html;
}

el('filter').addEventListener('input', renderList);
renderList();
renderOverview();
</script>
</body>
</html>
"""
with open("db/database-visualizer.html", "w", encoding="utf-8") as f:
    f.write(HTML.replace("__SCHEMA_JSON__", schema_js))

print("wrote db/schema-snapshot.sql, db/schema-snapshot.md, db/erd.mermaid, db/database-visualizer.html")
print("tables:", len(tables), "total rows:", sum(row_counts.values()))
conn.close()
