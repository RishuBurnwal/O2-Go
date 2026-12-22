"""Monitor PayPal network after clicking Continue as Guest to see why 'Almost done' stalls."""
import json, sys, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"

def api(path, data=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(data).encode() if data is not None else None, headers={"content-type": "application/json"}, method="POST")
    r = urllib.request.urlopen(req, timeout=40)
    return json.loads(r.read() or b"{}")

payload = {
    "sessionId": "sess-pp-net-%d" % int(time.time()), "paymentMethod": "card-credit",
    "lines": [{"kind": "accessory", "accessoryId": "oxygo-fit-backpack", "qty": 1}],
    "contact": {"email": "pp-net-%d@example.com" % int(time.time()), "phone": "5551234567"},
    "shipping": {"fullName": "Guest Buyer", "line1": "1 Main St", "city": "Glendale", "state": "CA", "zip": "91203", "country": "US"},
    "delivery": {"method": "standard", "locationType": "House"},
    "rx": {"acknowledged": True, "sendLater": True},
}
d = api("/api/checkout/paypal/create", payload)
oid = d.get("orderId")
print("order:", oid)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1280, "height": 1100})
    page = ctx.new_page()
    logging = {"on": False}
    def on_resp(r):
        if not logging["on"]:
            return
        u = r.url
        if r.request.resource_type in ("xhr", "fetch") or r.status >= 400:
            try:
                body = r.text()[:250].replace("\n", " ")
            except Exception:
                body = ""
            print("RES", r.status, r.request.method, u[:130], "|", body[:200])
    page.on("response", on_resp)
    page.on("requestfailed", lambda r: print("FAIL", r.method, r.url[:120], r.failure) if logging["on"] else None)
    page.goto(f"https://www.sandbox.paypal.com/checkoutnow?token={oid}", wait_until="domcontentloaded", timeout=90000)
    page.wait_for_timeout(5000)
    page.locator("button:has-text('Pay with Credit or Debit Card')").first.click()
    page.wait_for_timeout(7000)
    page.select_option("#country", "US")
    page.wait_for_timeout(3000)
    page.wait_for_selector("#billingState option[value='CA']", state="attached", timeout=15000)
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
    page.fill("#email", "pp-net-%d@example.com" % int(time.time()))
    page.wait_for_timeout(1000)
    logging["on"] = True
    page.locator("button:has-text('Continue as Guest')").first.click()
    page.wait_for_timeout(20000)
    print("URL after:", page.url[:150])
    body = page.locator("body").inner_text()
    print("almost shown:", "Almost done" in body, "| signin:", "Log in to your PayPal" in body)
    page.screenshot(path=".freebuff/_shot_pp_net.png", full_page=False)
    browser.close()
