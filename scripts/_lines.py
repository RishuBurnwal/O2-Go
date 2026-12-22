import sys, re
sys.stdout.reconfigure(encoding="utf-8")
a = int(sys.argv[1]); b = int(sys.argv[2])
p = sys.argv[3] if len(sys.argv) > 3 else "public/api/index.php"
lines = open(p, encoding="utf-8").read().splitlines()
for i in range(a - 1, min(b, len(lines))):
    print(f"{i+1}: {lines[i]}")
