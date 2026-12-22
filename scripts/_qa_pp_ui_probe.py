"""Probe the live checkout page: fill form, inspect PayPal button iframe, click it, capture popup."""
import re, time, os
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"
SHOTS = ".freebuff/_shots"
os.makedirs(SHOTS, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, locale="en-US")
    page = ctx.new_page()
    page.set_default_timeout(25000)
    reqs = []
    page.on("request", lambda r: reqs.append((r.method, r.url[:110])) if "paypal" in r.url.lower() else None)

    page.goto(BASE + "/products/inogen-rove-6", wait_until="domcontentloaded")
    page.wait_for_timeout(2500)
    page.locator("button:has-text('Add to Cart')").first.click()
    page.wait_for_timeout(1200)
    page.locator("button:has-text('Continue without')").first.click()
    page.wait_for_timeout(2500)
    print("url:", page.url)

    page.fill("#co-email", "pp-ui-probe@example.com")
    page.fill("#co-phone", "5551234567")
    page.fill("#co-firstname", "PP")
    page.fill("#co-lastname", "Probe")
    page.fill("#co-line1", "1 Main St")
    page.fill("#co-city", "Glendale")
    page.select_option("#co-state", "CA")
    page.fill("#co-zip", "91203")
    page.locator("#co-acknowledge").check()
    page.locator("#co-rx-later").check()
    page.wait_for_timeout(500)

    # wait for paypal sdk + button render
    for i in range(20):
        page.wait_for_timeout(1000)
        iframes = page.locator("iframe").evaluate_all("els => els.map(e => ({src:(e.src||'').slice(0,120), title:e.title}))")
        if any("paypal" in (f.get("src") or "").lower() for f in iframes):
            break
    page.wait_for_timeout(4000)
    iframes = page.locator("iframe").evaluate_all("els => els.map(e => ({src:(e.src||'').slice(0,150), title:e.title, id:e.id, name:e.name}))")
    print("IFRAMES:", iframes)
    page.screenshot(path=SHOTS + "/20_checkout_paypal.png", full_page=False)
    cont = page.locator("[data-testid=paypal-buttons], #paypal-buttons-container, [id*=paypal]").count()
    print("paypal containers:", cont, "| reqs:", len(reqs))
    for r in reqs[:10]:
        print("  REQ", r)
    browser.close()
