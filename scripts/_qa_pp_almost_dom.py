"""Reach the 'Almost done' interstitial and dump its DOM + any buttons/links inside."""
import json, sys, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"

def api(path, data=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(data).encode() if data is not None else None, headers={"content-type": "application/json"}, method="POST")
    r = urllib.request.urlopen(req, timeout=40)
    return json.loads(r.read() or b"{}")

payload = {
    "sessionId": "sess-pp-almost-%d" % int(time.time()), "paymentMethod": "card-credit",
    "lines": [{"kind": "accessory", "accessoryId": "oxygo-fit-backpack", "qty": 1}],
    "contact": {"email": "pp-almost-%d@example.com" % int(time.time()), "phone": "5551234567"},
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
    page.on("console", lambda m: print("CONSOLE", m.type, m.text[:200]) if m.type in ("error", "warning") else None)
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
    page.fill("#email", "pp-almost-%d@example.com" % int(time.time()))
    page.wait_for_timeout(1000)
    page.locator("button:has-text('Continue as Guest')").first.click()
    page.wait_for_timeout(7000)
    print("URL:", page.url[:140])
    info = page.evaluate("""() => {
        const out = {};
        const all = [...document.querySelectorAll('*')];
        const el = all.find(e => (e.innerText||'').trim().startsWith('Almost done'));
        if (el) {
            let box = el;
            for (let i=0; i<6 && box.parentElement; i++) box = box.parentElement;
            out.box_html = box.outerHTML.slice(0, 4000);
            out.box_tag = box.tagName + '#' + box.id + '.' + (box.className||'').toString().slice(0,80);
        }
        out.iframes = [...document.querySelectorAll('iframe')].map(f => ({src:(f.src||'').slice(0,150), id:f.id, cls:(f.className||'').toString().slice(0,60)}));
        out.top_buttons = [...document.querySelectorAll('button,a')].filter(e => {
            const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
            return r.width>0 && r.height>0 && s.visibility!=='hidden' && s.display!=='none';
        }).map(e => ({tag:e.tagName, txt:(e.innerText||'').trim().slice(0,40), id:e.id||'', cls:(e.className||'').toString().slice(0,50), href:(e.href||'').slice(0,90), y:Math.round(e.getBoundingClientRect().top)}));
        return out;
    }""")
    print("BOX:", info.get("box_tag"))
    print("BOX_HTML:", info.get("box_html", "")[:3500])
    print("IFRAMES:", info.get("iframes"))
    print("BUTTONS:", info.get("top_buttons"))
    page.screenshot(path=".freebuff/_shot_pp_almost3.png", full_page=False)
    browser.close()
