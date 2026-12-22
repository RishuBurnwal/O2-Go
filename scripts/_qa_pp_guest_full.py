"""PayPal sandbox guest card flow — proper 'Continue as Guest' click + interstitial handling.
Creates a real PayPal sandbox order via the live site API, pays with a sandbox test card,
then waits for redirect back to o2gohub.com and reports the result.
"""
import json, sys, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"
CARD = sys.argv[1] if len(sys.argv) > 1 else "4005519200000004"
EMAIL = sys.argv[2] if len(sys.argv) > 2 else "pp-guest-%d@example.com" % int(time.time())

def api(path, data=None, method=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(data).encode() if data is not None else None,
                                 headers={"content-type": "application/json"}, method=method or ("POST" if data is not None else "GET"))
    try:
        r = urllib.request.urlopen(req, timeout=40)
        raw = r.read()
        return r.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read()
        return e.code, (json.loads(raw) if raw else {})

payload = {
    "sessionId": "sess-pp-guest-%d" % int(time.time()), "paymentMethod": "card-credit",
    "lines": [{"kind": "accessory", "accessoryId": "oxygo-fit-backpack", "qty": 1}],
    "contact": {"email": EMAIL, "phone": "5551234567"},
    "shipping": {"fullName": "Guest Buyer", "line1": "1 Main St", "city": "Glendale", "state": "CA", "zip": "91203", "country": "US"},
    "delivery": {"method": "standard", "locationType": "House"},
    "rx": {"acknowledged": True, "sendLater": True},
}
s, d = api("/api/checkout/paypal/create", payload)
oid = d.get("orderId")
print("CREATE:", s, "orderId=", oid, "amount=", d.get("amount"), "demo=", d.get("demo"))
if not oid or d.get("demo"):
    raise SystemExit("create failed / demo mode")

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1280, "height": 1100})
    page = ctx.new_page()
    page.goto(f"https://www.sandbox.paypal.com/checkoutnow?token={oid}", wait_until="domcontentloaded", timeout=90000)
    page.wait_for_timeout(5000)
    page.locator("button:has-text('Pay with Credit or Debit Card'), a:has-text('Pay with Credit or Debit Card')").first.click()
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
    page.wait_for_timeout(800)
    page.locator("button:has-text('Continue')").first.click()
    page.wait_for_timeout(9000)
    print("STEP2 url:", page.url[:100])
    # Now on 'Save your info' page -> click Continue as Guest
    guest = page.locator("button:has-text('Continue as Guest'), a:has-text('Continue as Guest')")
    print("guest buttons:", guest.count())
    if guest.count():
        guest.first.click()
        page.wait_for_timeout(6000)
    print("AFTER GUEST url:", page.url[:120])
    print("AFTER GUEST body:", page.locator("body").inner_text().replace("\n", " | ")[:900])
    # look for an interstitial confirm button
    for label in ["Continue", "Agree & Continue", "Pay Now", "Finish", "Complete"]:
        loc = page.locator(f"button:has-text('{label}')")
        if loc.count() and loc.first.is_visible():
            try:
                print("trying interstitial button:", label)
                loc.first.click(timeout=4000)
                page.wait_for_timeout(5000)
                print("after", label, "url:", page.url[:120])
            except Exception as e:
                print("interstitial click err:", str(e)[:120])
    # wait for redirect back to merchant
    for i in range(20):
        page.wait_for_timeout(3000)
        u = page.url
        print(f"[{3*(i+1)}s] url={u[:120]}")
        if "o2gohub.com" in u:
            break
    print("FINAL URL:", page.url[:200])
    print("FINAL BODY:", page.locator("body").inner_text().replace("\n", " | ")[:700])
    page.screenshot(path=".freebuff/_shot_pp_guest_full.png", full_page=False)
    browser.close()
    print("PAYPAL_ORDER_ID=" + str(oid))
