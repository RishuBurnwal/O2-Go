import re, sys
sys.stdout.reconfigure(encoding="utf-8")
s = open("public/api/index.php", encoding="utf-8").read()
for key in ["require_admin()", "require_permission(", "audit_log(", "rx_cases", "shipments", "refunds", "manual_reconciliations", "audit_log", "rx_documents"]:
    print(key, s.count(key))
print("--- require_admin routes without permission ---")
lines = s.splitlines()
for i, l in enumerate(lines, 1):
    if "require_admin()" in l:
        window = "\n".join(lines[i - 1:i + 14])
        if "require_permission(" not in window and "/admin/team" not in "\n".join(lines[max(0, i - 6):i + 1]) and "account" not in "\n".join(lines[max(0, i - 8):i + 1]):
            print(i, l.strip())
