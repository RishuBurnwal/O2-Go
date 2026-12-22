"""Fill the new PayPal sandbox checkoutweb/signup card form (country US) and dump visible buttons."""
import json, sys, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"

def api(path, data=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(data).encode() if data is not None else None, headers={"content-type": "application/json"}, method="POST")
    r = urllib.request.urlopen(req, timeout=40)
    return json.loads(r.read() or b"{}")

payload = {
    "sessionId": "sess-pp-new2-%d" % int(time.time()), "paymentMethod": "card-credit",
    "lines": [{"kind": "accessory", "accessoryId": "oxygo-fit-backpack", "qty": 1}],
    "contact": {"email": "pp-new2@example.com", "phone": "5551234567"},
    "shipping": {"fullName": "New Buyer", "line1": "1 Main St", "city": "Glendale", "state": "CA", "zip": "91203", "country": "US"},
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
    page.goto(f"https://www.sandbox.paypal.com/checkoutnow?token={oid}", wait_until="domcontentloaded", timeout=90000)
    page.wait_for_timeout(5000)
    page.locator("button:has-text('Pay with Credit or Debit Card')").first.click()
    page.wait_for_timeout(7000)
    page.select_option("#country", "US")
    page.wait_for_timeout(3000)
    try:
        page.wait_for_selector("#billingState option[value='CA']", state="attached", timeout=15000)
        print("CA option present")
    except Exception as e:
        print("CA not present:", str(e)[:100])
    page.fill("#cardNumber", "4005519200000004")
    page.fill("#cardExpiry", "01/30")
    page.fill("#cardCvv", "123")
    page.fill("#firstName", "Guest")
    page.fill("#lastName", "Buyer")
    page.fill("#billingLine1", "1 Main St")
    page.fill("#billingCity", "Glendale")
    try:
        page.select_option("#billingState", "CA")
    except Exception as e:
        print("state select err:", str(e)[:120])
    page.fill("#billingPostalCode", "91203")
    page.fill("#phone", "5551234567")
    page.fill("#email", "pp-new2@example.com")
    page.wait_for_timeout(1000)
    # Scroll to bottom and dump all visible buttons
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    page.wait_for_timeout(1500)
    els = page.evaluate("""() => [...document.querySelectorAll('button,a')].map(e => {
        const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
        return {tag:e.tagName, txt:(e.innerText||'').trim().slice(0,60), id:e.id||'', vis: r.width>0 && r.height>0 && s.visibility!=='hidden' && s.display!=='none', y:Math.round(r.top), x:Math.round(r.left), dis: e.disabled||false};
    }).filter(e => e.vis)""")
    for e in els:
        print("  BTN", e)
    page.screenshot(path=".freebuff/_shot_pp_new2.png", full_page=True)
    browser.close()
