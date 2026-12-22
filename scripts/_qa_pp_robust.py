"""Robust PayPal sandbox guest checkout: wait properly, realistic UA, observe 'Almost done' progression."""
import json, sys, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")

def api(path, data=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(data).encode() if data is not None else None, headers={"content-type": "application/json"}, method="POST")
    r = urllib.request.urlopen(req, timeout=40)
    return json.loads(r.read() or b"{}")

payload = {
    "sessionId": "sess-pp-rob-%d" % int(time.time()), "paymentMethod": "card-credit",
    "lines": [{"kind": "accessory", "accessoryId": "oxygo-fit-backpack", "qty": 1}],
    "contact": {"email": "pp-rob-%d@example.com" % int(time.time()), "phone": "5551234567"},
    "shipping": {"fullName": "Guest Buyer", "line1": "1 Main St", "city": "Glendale", "state": "CA", "zip": "91203", "country": "US"},
    "delivery": {"method": "standard", "locationType": "House"},
    "rx": {"acknowledged": True, "sendLater": True},
}
d = api("/api/checkout/paypal/create", payload)
oid = d.get("orderId")
print("order:", oid)
if not oid:
    raise SystemExit("no order")

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=["--disable-blink-features=AutomationControlled"])
    ctx = browser.new_context(viewport={"width": 1280, "height": 1100}, user_agent=UA, locale="en-US", timezone_id="America/Los_Angeles")
    ctx.add_init_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined});")
    page = ctx.new_page()
    page.goto(f"https://www.sandbox.paypal.com/checkoutnow?token={oid}", wait_until="domcontentloaded", timeout=90000)
    try:
        page.wait_for_selector("button:has-text('Pay with Credit or Debit Card')", timeout=30000)
        page.locator("button:has-text('Pay with Credit or Debit Card')").first.click()
    except Exception as e:
        print("landing err:", str(e)[:150]); print("url:", page.url[:120]); print(page.locator("body").inner_text()[:400]); browser.close(); raise SystemExit(1)
    page.wait_for_selector("#cardNumber", timeout=30000)
    page.wait_for_timeout(2000)
    page.select_option("#country", "US")
    page.wait_for_timeout(2500)
    page.wait_for_selector("#billingState option[value='CA']", state="attached", timeout=20000)
    page.fill("#cardNumber", "4005519200000004")
    page.fill("#cardExpiry", "01/30")
    page.fill("#cardCvv", "123")
    page.fill("#firstName", "Guest")
    page.fill("#lastName", "Buyer")
    page.fill("#billingLine1", "1 Main St")
    page.fill("#billingCity", "Glendale")
    page.select_option("#billingState", "CA")
    page.fill("#billingPostalCode", "91203")
    page.fill("#phone", "5551234567")
    page.fill("#email", "pp-rob-%d@example.com" % int(time.time()))
    page.wait_for_timeout(1000)
    guest = page.locator("button:has-text('Continue as Guest')")
    guest.wait_for(state="visible", timeout=20000)
    guest.first.click()
    for i in range(15):
        page.wait_for_timeout(4000)
        body = page.locator("body").inner_text()
        print(f"[{4*(i+1)}s] url={page.url[:100]} | almost={'Almost done' in body}")
        if "o2gohub.com" in page.url:
            break
        if "Almost done" not in body and i >= 3:
            print("  body:", body.replace("\n", " | ")[:500])
    print("FINAL URL:", page.url[:200])
    print("FINAL BODY:", page.locator("body").inner_text().replace("\n", " | ")[:800])
    page.screenshot(path=".freebuff/_shot_pp_robust.png", full_page=False)
    browser.close()
    print("PAYPAL_ORDER_ID=" + str(oid))
