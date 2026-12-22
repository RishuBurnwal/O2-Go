import json, urllib.request, urllib.error

payload = {
    "name": "Test User QA",
    "email": "qa.test@example.com",
    "phone": "5559876543",
    "topic": "Product advice",
    "message": "Need help comparing Inogen Rove 6 and OxyGo portable concentrators for travel use.",
    "contactPreference": "phone",
    "source": "need-help",
    "pagePath": "/need-help",
}
req = urllib.request.Request(
    "https://o2gohub.com/api/leads",
    data=json.dumps(payload).encode(),
    headers={"content-type": "application/json"},
    method="POST",
)
try:
    with urllib.request.urlopen(req, timeout=30) as r:
        print("STATUS", r.status)
        print(r.read().decode())
except urllib.error.HTTPError as e:
    print("STATUS", e.code)
    print(e.read().decode())
