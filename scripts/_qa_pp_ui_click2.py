"""Scroll to Payment section, screenshot it, dump paypal iframe content and click Pay button."""
import os, time
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"
SHOTS = ".freebuff/_shots"
os.makedirs(SHOTS, exist_ok=True)
EMAIL = f"pp-ui2-{int(time.time())}@example.com"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, locale="en-US")
    page = ctx.new_page()
    page.set_default_timeout(30000)
    popups = []
    ctx.on("page", lambda pg: popups.append(pg))
    page.on("console", lambda m: print("CONSOLE", m.type, m.text[:160]) if m.type == "error" else None)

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
    for i in range(25):
        page.wait_for_timeout(1000)
        if page.locator("iframe[title=PayPal]").count():
            break
    page.wait_for_timeout(5000)
    # scroll to payment section
    page.locator("h2:has-text('5. Payment')").scroll_into_view_if_needed()
    page.wait_for_timeout(1500)
    page.screenshot(path=SHOTS + "/24_payment_section.png", full_page=False)

    ifr = page.locator("iframe[title=PayPal]")
    box = ifr.bounding_box()
    print("iframe box:", box)
    frame_el = ifr.element_handle()
    fr = frame_el.content_frame()
    print("frame url:", (fr.url or "")[:120] if fr else None)
    if fr:
        try:
            print("FRAME HTML len:", len(fr.content()))
            print("FRAME TEXT:", fr.locator("body").inner_text().replace("\n", " | ")[:300])
        except Exception as e:
            print("frame content err:", str(e)[:200])
    # Try clicking the iframe center coordinates
    if box:
        page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.25)
        page.wait_for_timeout(7000)
    print("POPUPS after click:", len(popups), "url:", page.url[:100])
    for i, pg in enumerate(popups):
        try:
            pg.wait_for_load_state("domcontentloaded", timeout=20000)
            print("POPUP", i, "URL:", pg.url[:150])
            pg.wait_for_timeout(5000)
            print("POPUP", i, "TEXT:", pg.locator("body").inner_text().replace("\n", " | ")[:600])
            pg.screenshot(path=SHOTS + f"/25_popup_{i}.png")
        except Exception as e:
            print("popup err:", str(e)[:150])
    if not popups:
        print("page body after click:", page.locator("body").inner_text()[:600].replace("\n", " | "))
    page.screenshot(path=SHOTS + "/26_after_click.png")
    print("EMAIL=" + EMAIL)
    browser.close()
