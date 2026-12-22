import re, sys
sys.stdout.reconfigure(encoding="utf-8")
s = open("db/schema.sql", encoding="utf-8").read()
for m in re.finditer(r"CREATE TABLE IF NOT EXISTS `?(\w+)`?\s*\((.*?)\)\s*ENGINE", s, re.S):
    name, body = m.group(1), m.group(2)
    cols = []
    for line in body.splitlines():
        line = line.strip().rstrip(",")
        if not line or line.startswith(("PRIMARY", "UNIQUE", "KEY", "INDEX", "CONSTRAINT", "FOREIGN")):
            continue
        cols.append(line.split()[0].strip("`"))
    print(f"{name}: {', '.join(cols)}")
