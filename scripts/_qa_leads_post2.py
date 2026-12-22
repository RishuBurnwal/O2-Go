import json, urllib.request, urllib.error

# simulate browser fetch (same-origin, content-type json, no custom headers)
payload = {
    "name": "QA Browser Lead",
    "email": "qa.browser2@example.com",
    "phone": "555-987-6543",
    "topic": "Product advice",
    "message": "Second browser submission test for lead creation verification.",
    "contactPreference": "phone",
    "source": "need-help",
    "pagePath": "/need-help",
}
headers = {
    "content-type": "application/json",
    "origin": "https://o2gohub.com",
    "referer": "https://o2gohub.com/need-help",
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
}
req = urllib.request.Request(
    "https://o2gohub.com/api/leads",
    data=json.dumps(payload).encode(),
    headers=headers,
    method="POST",
)
try:
    with urllib.request.urlopen(req, timeout=30) as r:
        print("STATUS", r.status)
        print(r.read().decode())
except urllib.error.HTTPError as e:
    print("STATUS", e.code)
    print(e.read().decode())
