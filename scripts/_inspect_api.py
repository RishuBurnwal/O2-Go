import sys, re
sys.stdout.reconfigure(encoding="utf-8")
p = "public/api/index.php"
lines = open(p, encoding="utf-8").read().splitlines()
print("LINES", len(lines))
for i, l in enumerate(lines, 1):
    if re.match(r"^\s*function\s+\w+", l) or re.match(r"^\s*const\s+", l):
        print(f"{i}: {l.strip()}")
print("--- ROUTES ---")
for i, l in enumerate(lines, 1):
    if "segments[0]" in l and "===" in l:
        print(f"{i}: {l.strip()[:180]}")
