import re, sys, pathlib

root = pathlib.Path("src")
pat = re.compile(r"@/lib/catalog|\.\./lib/catalog|lib/catalog")
for p in sorted(root.rglob("*")):
    if p.suffix not in (".ts", ".tsx"):
        continue
    for i, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
        if pat.search(line) or re.search(r"generated-(products|accessories)|lib/products\b", line):
            print(f"{p.as_posix()}:{i}: {line.strip()}")

print("=== catalog exports ===")
cat = pathlib.Path("src/lib/catalog.ts").read_text(encoding="utf-8").splitlines()
for i, line in enumerate(cat, 1):
    if line.startswith("export "):
        print(f"{i}: {line[:160]}")
