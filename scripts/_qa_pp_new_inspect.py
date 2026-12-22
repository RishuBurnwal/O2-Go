"""Inspect the new PayPal sandbox checkoutweb/signup page DOM."""
import json, sys, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"

def api(path, data=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(data).encode() if data is not None else None, headers={"content-type": "application/json"}, method="POST")
    r = urllib.request.urlopen(req, timeout=40)
    return json.loads(r.read() or b"{}")

payload = {
    "sessionId": "sess-pp-new-%d" % int(time.time()), "paymentMethod": "card-credit",
    "lines": [{"kind": "accessory", "accessoryId": "oxygo-fit-backpack", "qty": 1}],
    "contact": {"email": "pp-new@example.com", "phone": "5551234567"},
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
    page.wait_for_timeout(6000)
    print("URL1:", page.url[:120])
    # dump visible clickables
    def dump(tag):
        print("=== " + tag + " url=" + page.url[:100])
        els = page.evaluate("""() => [...document.querySelectorAll('button,a,input,select')].filter(e => {
            const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
            return r.width>0 && r.height>0 && s.visibility!=='hidden' && s.display!=='none';
        }).map(e => ({tag:e.tagName, type:e.type||'', txt:(e.innerText||e.value||'').trim().slice(0,45), id:e.id||'', name:e.name||'', ph:e.placeholder||'', x:Math.round(e.getBoundingClientRect().left), y:Math.round(e.getBoundingClientRect().top), checked: e.checked||false}))""")
        for e in els[:60]:
            print("  ", e)
    dump("landing")
    # click pay with card
    card = page.locator("button:has-text('Pay with debit or credit card'), button:has-text('Pay with credit or debit card'), a:has-text('debit or credit')")
    print("card buttons:", card.count())
    if card.count():
        card.first.click()
        page.wait_for_timeout(6000)
        dump("after card click")
    page.screenshot(path=".freebuff/_shot_pp_new1.png", full_page=False)
    browser.close()
