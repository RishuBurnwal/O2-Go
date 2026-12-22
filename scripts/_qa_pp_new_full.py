"""Full PayPal sandbox guest card payment via the live o2gohub.com API + checkoutweb/signup UI."""
import json, sys, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"
CARD = sys.argv[1] if len(sys.argv) > 1 else "4005519200000004"
EMAIL = sys.argv[2] if len(sys.argv) > 2 else "pp-guest-%d@example.com" % int(time.time())

def api(path, data=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(data).encode() if data is not None else None, headers={"content-type": "application/json"}, method="POST")
    r = urllib.request.urlopen(req, timeout=40)
    return json.loads(r.read() or b"{}")

payload = {
    "sessionId": "sess-pp-guest-%d" % int(time.time()), "paymentMethod": "card-credit",
    "lines": [{"kind": "accessory", "accessoryId": "oxygo-fit-backpack", "qty": 1}],
    "contact": {"email": EMAIL, "phone": "5551234567"},
    "shipping": {"fullName": "Guest Buyer", "line1": "1 Main St", "city": "Glendale", "state": "CA", "zip": "91203", "country": "US"},
    "delivery": {"method": "standard", "locationType": "House"},
    "rx": {"acknowledged": True, "sendLater": True},
}
d = api("/api/checkout/paypal/create", payload)
oid = d.get("orderId")
print("CREATE: orderId=", oid, "amount=", d.get("amount"), "demo=", d.get("demo"))
if not oid:
    raise SystemExit("create failed")

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1280, "height": 1100})
    page = ctx.new_page()
    page.goto(f"https://www.sandbox.paypal.com/checkoutnow?token={oid}", wait_until="domcontentloaded", timeout=90000)
    page.wait_for_timeout(5000)
    page.locator("button:has-text('Pay with Credit or Debit Card')").first.click()
    page.wait_for_timeout(7000)
    page.select_option("#country", "US")
    page.wait_for_timeout(3000)
    page.wait_for_selector("#billingState option[value='CA']", state="attached", timeout=15000)
    page.fill("#cardNumber", CARD)
    page.fill("#cardExpiry", "01/30")
    page.fill("#cardCvv", "123")
    page.fill("#firstName", "Guest")
    page.fill("#lastName", "Buyer")
    page.fill("#billingLine1", "1 Main St")
    page.fill("#billingCity", "Glendale")
    page.select_option("#billingState", "CA")
    page.fill("#billingPostalCode", "91203")
    page.fill("#phone", "5551234567")
    page.fill("#email", EMAIL)
    page.wait_for_timeout(1000)
    page.locator("button:has-text('Continue as Guest')").first.click()
    for i in range(10):
        page.wait_for_timeout(4000)
        print(f"[{4*(i+1)}s] url={page.url[:130]}")
        if "o2gohub.com" in page.url:
            break
    print("PAGE TEXT:", page.locator("body").inner_text().replace("\n", " | ")[:1200])
    page.screenshot(path=".freebuff/_shot_pp_new3.png", full_page=False)
    browser.close()
    print("PAYPAL_ORDER_ID=" + str(oid))
