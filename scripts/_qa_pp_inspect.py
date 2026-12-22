"""Detailed inspect of PayPal sandbox 'Almost done' step - dump DOM + visible clickables + iframes."""
import json, urllib.request
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"

def api(path, data=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(data).encode() if data is not None else None, headers={"content-type": "application/json"}, method="POST")
    r = urllib.request.urlopen(req, timeout=40)
    return json.loads(r.read() or b"{}")

payload = {
    "sessionId": "sess-pp-diag3", "reference": "O2G-2026-PPDIA3", "paymentMethod": "paypal",
    "lines": [{"kind": "accessory", "accessoryId": "oxygo-fit-backpack", "qty": 1}],
    "contact": {"email": "pp-diag3@example.com", "phone": "5551234567"},
    "shipping": {"fullName": "Diag Buyer", "line1": "1 Main St", "city": "Glendale", "state": "CA", "zip": "91203", "country": "US"},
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
    page.locator("button:has-text('Pay with Credit or Debit Card'), a:has-text('Pay with Credit or Debit Card')").first.click()
    page.wait_for_timeout(7000)
    page.select_option("#country", "US")
    page.wait_for_timeout(3000)
    page.wait_for_selector("#billingState option[value='CA']", state="attached", timeout=15000)
    page.fill("#cardNumber", "4005519200000004")
    page.fill("#cardExpiry", "01/30")
    page.fill("#cardCvv", "123")
    page.fill("#firstName", "Diag")
    page.fill("#lastName", "Buyer")
    page.fill("#billingLine1", "1 Main St")
    page.fill("#billingCity", "Glendale")
    page.select_option("#billingState", "CA")
    page.fill("#billingPostalCode", "91203")
    page.fill("#phone", "5551234567")
    page.fill("#email", "pp-diag3@example.com")
    page.wait_for_timeout(800)
    page.locator("button:has-text('Continue as Guest'), button:has-text('Create Account & Continue')").first.click()
    page.wait_for_timeout(8000)
    print("url:", page.url[:120])
    print("frames:", [(f.url[:80]) for f in page.frames])
    html = page.evaluate("() => document.body.innerHTML.length")
    print("body len:", html)
    # dump text of full body
    txt = page.locator("body").inner_text()
    print("BODY TEXT:", txt.replace("\n", " | ")[:1500])
    els = page.evaluate("""() => [...document.querySelectorAll('button,a,[role=button],input[type=submit]')].map(e => {
        const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
        return {tag: e.tagName, txt: (e.innerText||e.value||'').trim().slice(0,50), vis: r.width>0 && r.height>0 && s.visibility!=='hidden' && s.display!=='none', y: Math.round(r.top), x: Math.round(r.left), id: e.id, cls: (e.className||'').toString().slice(0,60)};
    }).filter(e => e.vis)""")
    for e in els:
        print("  VIS", e)
    # check for modal / dialog containers
    mods = page.evaluate("""() => [...document.querySelectorAll('[role=dialog], [class*=modal i], [class*=overlay i], [id*=modal i], [class*=spinner i]')].map(e => ({tag:e.tagName, id:e.id, cls:(e.className||'').toString().slice(0,80), txt:(e.innerText||'').slice(0,120)}))""")
    print("modals:", mods[:20])
    page.screenshot(path=".freebuff/_shot_pp_almost2.png", full_page=False)
    page.wait_for_timeout(12000)
    print("AFTER WAIT url:", page.url[:140])
    print("AFTER WAIT body:", page.locator("body").inner_text().replace("\n"," | ")[:800])
    browser.close()
