"""List every CSV row compactly: type, SKU, parent, published, name, categories, price."""
import csv, sys

sys.stdout.reconfigure(encoding="utf-8")
with open("OCS-Products-All.csv", encoding="utf-8-sig", newline="") as fh:
    rows = list(csv.DictReader(fh))

print("total:", len(rows))
for r in rows:
    print(
        f"{r['ID']:>5} {r['Type'][:5]:5} sku={r['SKU'][:10]:10} parent={r['Parent'][:6]:6} "
        f"pub={r['Published'][:1]} price={r['Regular price'][:8]:8} sale={r['Sale price'][:8]:8} "
        f"cats={(r['Categories'] or '-')[:110]} | {r['Name'][:75]}"
    )
