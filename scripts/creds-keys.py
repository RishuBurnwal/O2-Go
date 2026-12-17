import json
with open(".freebuff/host-creds.json", encoding="utf-8") as f:
    c = json.load(f)
for k, v in c.items():
    if any(s in k.lower() for s in ("pass", "secret", "key")):
        print(k, "= ***")
    else:
        print(k, "=", v)
