import csv
from collections import Counter

with open("OCS-Products-All.csv", encoding="utf-8-sig", newline="") as fh:
    rows = list(csv.DictReader(fh))
print(Counter(r["Type"] for r in rows))
for r in rows:
    if r["Type"] != "simple":
        print(r["ID"], "|", r["Type"], "|", r["SKU"], "|", r["Parent"], "|", r["Published"], "|", r["Name"][:70], "| price:", r["Regular price"], r["Sale price"], "| cats:", r["Categories"][:80])
print("---- simple rows sample ----")
for r in rows:
    if r["Type"] == "simple":
        print(r["ID"], "|", r["SKU"], "|", r["Published"], "|", r["Name"][:70], "| price:", r["Regular price"], r["Sale price"], "| cats:", r["Categories"][:80])
