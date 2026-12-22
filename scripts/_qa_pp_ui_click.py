"""Real-user PayPal checkout via live checkout page: click PayPal button -> popup -> sandbox guest card -> redirect back.
Handles popup windows and inspects what sandbox page asks."""
import json, os, re, time
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"
SHOTS = ".freebuff/_shots"
os.makedirs(SHOTS, exist_ok=True)
EMAIL = f"pp-ui-{int(time.time())}@example.com"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, locale="en-US")
    page = ctx.new_page()
    page.set_default_timeout(30000)
    popups = []
    ctx.on("page", lambda pg: popups.append(pg))

    page.goto(BASE + "/products/inogen-rove-6", wait_until="domcontentloaded")
    page.wait_for_timeout(2500)
    page.locator("button:has-text('Add to Cart')").first.click()
    page.wait_for_timeout(1200)
    page.locator("button:has-text('Continue without')").first.click()
    page.wait_for_timeout(2500)

    page.fill("#co-email", EMAIL)
    page.fill("#co-phone", "5551234567")
    page.fill("#co-firstname", "PP")
    page.fill("#co-lastname", "UiBuyer")
    page.fill("#co-line1", "1 Main St")
    page.fill("#co-city", "Glendale")
    page.select_option("#co-state", "CA")
    page.fill("#co-zip", "91203")
    page.locator("#co-acknowledge").check()
    page.locator("#co-rx-later").check()
    page.wait_for_timeout(500)
    # wait for paypal button iframe
    for i in range(25):
        page.wait_for_timeout(1000)
        if page.locator("iframe[title=PayPal]").count():
            break
    page.wait_for_timeout(4000)
    print("PAYPAL IFRAME:", page.locator("iframe[title=PayPal]").count())
    page.screenshot(path=SHOTS + "/21_checkout_with_pp.png", full_page=False)

    # Click inside the paypal iframe (the iframe content is accessible as same-context? try frame)
    btns = []
    for f in page.frames:
        if "paypal" in (f.url or "").lower() or "zoid" in (f.name or "").lower() or f.name.startswith("__zoid__paypal_buttons"):
            try:
                b = f.locator("button, [role=button]").all()
                txts = [x.inner_text()[:40] for x in b]
                print("FRAME", (f.url or f.name)[:60], "buttons:", txts)
                if b:
                    btns = b
            except Exception as e:
                print("frame err:", str(e)[:100])
    # fallback: click the paypal iframe's first button
    pif = page.frame_locator("iframe[title=PayPal]")
    try:
        count = pif.locator("button, [role=button]").count()
        print("frame_locator buttons:", count)
        if count:
            pif.locator("button, [role=button]").first.click()
    except Exception as e:
        print("frame_locator click err:", str(e)[:200])

    page.wait_for_timeout(6000)
    print("POPUPS:", len(popups), "| URL:", page.url[:120])
    for i, pg in enumerate(popups):
        try:
            pg.wait_for_load_state("domcontentloaded", timeout=20000)
            print(f"POPUP {i} URL:", pg.url[:140])
            pg.wait_for_timeout(4000)
            print(f"POPUP {i} TEXT:", pg.locator("body").inner_text().replace("\n", " | ")[:500])
            pg.screenshot(path=SHOTS + f"/22_popup_{i}.png")
        except Exception as e:
            print("popup err:", str(e)[:150])
    if not popups:
        print("NO POPUP. page text:", page.locator("body").inner_text()[:400].replace("\n", " | "))
    page.screenshot(path=SHOTS + "/23_after_pp_click.png")
    print("EMAIL=" + EMAIL)
    browser.close()
