"""Full real-user PayPal checkout via live o2gohub.com checkout page:
product -> cart -> checkout form -> PayPal Smart Button -> popup -> sandbox guest card -> pay -> confirm page.
"""
import os, sys, time
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"
SHOTS = ".freebuff/_shots"
os.makedirs(SHOTS, exist_ok=True)
CARD = sys.argv[1] if len(sys.argv) > 1 else "4005519200000004"
STAMP = str(int(time.time()))
EMAIL = f"pp.real.{STAMP}@example.com"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=["--disable-blink-features=AutomationControlled"])
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, locale="en-US", timezone_id="America/Los_Angeles")
    ctx.add_init_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined});")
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
    page.fill("#co-firstname", "PayPal")
    page.fill("#co-lastname", "RealUser")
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
    page.locator("h2:has-text('5. Payment')").scroll_into_view_if_needed()
    page.wait_for_timeout(1200)
    ifr = page.locator("iframe[title=PayPal]")
    box = ifr.bounding_box()
    print("iframe box:", box)
    if box:
        page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.25)
    page.wait_for_timeout(6000)
    print("POPUPS:", len(popups))
    if not popups:
        print("NO POPUP"); page.screenshot(path=SHOTS + "/30_no_popup.png"); browser.close(); raise SystemExit(1)
    pp = popups[0]
    pp.set_default_timeout(30000)
    pp.wait_for_load_state("domcontentloaded", timeout=30000)
    print("POPUP URL:", pp.url[:130])
    # click 'Pay with Credit or Debit Card'
    try:
        pp.locator("button:has-text('Pay with Credit or Debit Card'), a:has-text('Pay with Credit or Debit Card')").first.click()
    except Exception as e:
        print("card btn err:", str(e)[:200]); pp.screenshot(path=SHOTS + "/31_pp_signin.png"); browser.close(); raise SystemExit(1)
    # wait for card form
    pp.wait_for_selector("#cardNumber", timeout=30000)
    pp.wait_for_timeout(2000)
    pp.select_option("#country", "US")
    pp.wait_for_timeout(2500)
    pp.wait_for_selector("#billingState option[value='CA']", state="attached", timeout=20000)
    pp.fill("#cardNumber", CARD)
    pp.fill("#cardExpiry", "01/30")
    pp.fill("#cardCvv", "123")
    pp.fill("#firstName", "PayPal")
    pp.fill("#lastName", "RealUser")
    pp.fill("#billingLine1", "1 Main St")
    pp.fill("#billingCity", "Glendale")
    pp.select_option("#billingState", "CA")
    pp.fill("#billingPostalCode", "91203")
    pp.fill("#phone", "5551234567")
    pp.fill("#email", EMAIL)
    pp.wait_for_timeout(1200)
    # button: Continue as Guest (preferred) else Continue
    guest = pp.locator("button:has-text('Continue as Guest')")
    if guest.count() and guest.first.is_visible():
        print("clicking Continue as Guest")
        guest.first.click()
    else:
        print("clicking Continue")
        pp.locator("button:has-text('Continue')").first.click()
    for i in range(24):
        pp.wait_for_timeout(5000)
        try:
            u = pp.url
            if pp.is_closed():
                print("popup closed"); break
            txt = pp.locator("body").inner_text()
        except Exception as e:
            print("popup read err:", str(e)[:120]); break
        print(f"[{5*(i+1)}s] url={u[:110]} | almost={'Almost done' in txt} | o2g={'o2gohub.com' in u}")
        if "o2gohub.com" in u:
            break
        if "Almost done" in txt and i == 3:
            pp.screenshot(path=SHOTS + "/32_almost_done.png")
    # Wait for main page confirmation
    print("MAIN URL:", page.url[:160])
    for i in range(12):
        page.wait_for_timeout(5000)
        body = page.locator("body").inner_text()
        if "confirmed" in body.lower() or "O2G-20" in body:
            break
        print(f"  main wait {5*(i+1)}s url={page.url[:100]}")
    body = page.locator("body").inner_text()
    print("MAIN TEXT:", body.replace("\n", " | ")[:1200])
    page.screenshot(path=SHOTS + "/33_final.png", full_page=False)
    print("EMAIL=" + EMAIL)
    browser.close()
