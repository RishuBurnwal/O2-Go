"""Headed Playwright attempt at PayPal sandbox guest card payment via live o2gohub.com API."""
import json, sys, time, urllib.request
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"
CARD = sys.argv[1] if len(sys.argv) > 1 else "4005519200000004"
EMAIL = "pp-headed-%d@example.com" % int(time.time())

def api(path, data=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(data).encode() if data is not None else None, headers={"content-type": "application/json"}, method="POST")
    r = urllib.request.urlopen(req, timeout=40)
    return json.loads(r.read() or b"{}")

payload = {
    "sessionId": "sess-pp-headed-%d" % int(time.time()),
    "reference": "O2G-2026-" + str(int(time.time()))[-6:],
    "paymentMethod": "card-credit",
    "lines": [{"kind": "accessory", "accessoryId": "oxygo-fit-backpack", "qty": 1}],
    "contact": {"email": EMAIL, "phone": "5551234567"},
    "shipping": {"fullName": "Headed Buyer", "line1": "1 Main St", "city": "Glendale", "state": "CA", "zip": "91203", "country": "US"},
    "delivery": {"method": "standard", "locationType": "House"},
    "rx": {"acknowledged": True, "sendLater": True},
}
d = api("/api/checkout/paypal/create", payload)
oid = d.get("orderId")
print("CREATE:", oid, d.get("amount"), "demo=", d.get("demo"))
print("EMAIL=", EMAIL)
if not oid:
    raise SystemExit(1)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--disable-blink-features=AutomationControlled", "--start-minimized"])
    ctx = browser.new_context(viewport={"width": 1280, "height": 950}, locale="en-US", timezone_id="America/Los_Angeles")
    ctx.add_init_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined});")
    page = ctx.new_page()
    page.goto(f"https://www.sandbox.paypal.com/checkoutnow?token={oid}", wait_until="domcontentloaded", timeout=90000)
    try:
        page.wait_for_selector("button:has-text('Pay with Credit or Debit Card')", timeout=30000)
        page.locator("button:has-text('Pay with Credit or Debit Card')").first.click()
        page.wait_for_selector("#cardNumber", timeout=30000)
        page.wait_for_timeout(2500)
        page.select_option("#country", "US")
        page.wait_for_timeout(3000)
        page.wait_for_selector("#billingState option[value='CA']", state="attached", timeout=20000)
        page.fill("#cardNumber", CARD)
        page.fill("#cardExpiry", "01/30")
        page.fill("#cardCvv", "123")
        page.fill("#firstName", "Headed")
        page.fill("#lastName", "Buyer")
        page.fill("#billingLine1", "1 Main St")
        page.fill("#billingCity", "Glendale")
        page.select_option("#billingState", "CA")
        page.fill("#billingPostalCode", "91203")
        page.fill("#phone", "5551234567")
        page.fill("#email", EMAIL)
        page.wait_for_timeout(1000)
        for label in ["Continue as Guest", "Continue", "Create Account & Continue"]:
            loc = page.locator(f"button:has-text('{label}')")
            if loc.count() and loc.first.is_visible():
                print("clicking:", label)
                loc.first.click()
                break
    except Exception as e:
        print("ERR during form:", str(e)[:200], "url:", page.url[:120])
    for i in range(28):
        page.wait_for_timeout(5000)
        try:
            body = page.locator("body").inner_text()
        except Exception:
            body = ""
        print(f"[{5*(i+1)}s] url={page.url[:110]} | almost={'Almost done' in body} | o2g={('o2gohub.com' in page.url)}")
        if "o2gohub.com" in page.url:
            break
        if "Almost done" not in body and i >= 4 and "signin" in page.url:
            print("  body:", body.replace("\n", " | ")[:300])
            break
    print("FINAL URL:", page.url[:200])
    try:
        print("FINAL TEXT:", page.locator("body").inner_text().replace("\n", " | ")[:900])
    except Exception:
        pass
    page.screenshot(path=".freebuff/_shot_pp_headed.png", full_page=False)
    browser.close()
print("PAYPAL_ORDER_ID=" + str(oid))
print("EMAIL=" + EMAIL)
