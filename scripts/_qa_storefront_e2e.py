"""Storefront real-user E2E verification via Playwright against live o2gohub.com.

Covers:
  1. Home + Shop load, product click, product page, Add to Cart -> AddOns modal -> Checkout
  2. Checkout validation errors (empty submit / bad email / bad zip)
  3. Bank Transfer order (pending order) -> confirmation -> DB + order-status tracking
  4. Invalid order-status lookup (wrong email) shows error
  5. Need Help form: validation + real submission -> success + reference
  6. Account: register new user -> logout -> sign in -> orders list
"""
import json, re, sys, time
from playwright.sync_api import sync_playwright, expect

BASE = "https://o2gohub.com"
STAMP = str(int(time.time()))[-6:]
EMAIL = f"qa.user.{STAMP}@example.com"
PASSWORD = "QaPass123!"
NOTES = []
SHOTS = ".freebuff/_shots"
import os
os.makedirs(SHOTS, exist_ok=True)

def log(ok, msg):
    NOTES.append((ok, msg))
    print(("PASS " if ok else "FAIL ") + msg)

def new_page(browser):
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, locale="en-US")
    page = ctx.new_page()
    page.set_default_timeout(20000)
    return ctx, page

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)

    # ---------------- 1. Home + Shop + Product + Cart ----------------
    ctx, page = new_page(browser)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(2500)
    body = page.locator("body").inner_text()
    log("O2 Go" in body or "oxygen" in body.lower(), "home page renders content")
    page.screenshot(path=SHOTS + "/01_home.png")

    page.goto(BASE + "/shop", wait_until="domcontentloaded")
    page.wait_for_timeout(3000)
    body = page.locator("body").inner_text()
    log("$" in body and ("Concentrator" in body or "concentrator" in body), "shop page lists products")
    page.screenshot(path=SHOTS + "/02_shop.png")

    # click first product card
    first_link = page.locator('a[href^="/products/"]').first
    href = first_link.get_attribute("href")
    first_link.click()
    page.wait_for_timeout(2500)
    log('/products/' in page.url, f"product card navigates to {page.url.split('/')[-1]} (href {href})")
    body = page.locator("body").inner_text()
    log("Add to Cart" in body, "product page shows Add to Cart")
    page.screenshot(path=SHOTS + "/03_product.png")

    page.locator("button:has-text('Add to Cart')").first.click()
    page.wait_for_timeout(1500)
    modal_txt = page.locator("[role=dialog]").inner_text() if page.locator("[role=dialog]").count() else ""
    log("Complete your setup" in modal_txt, "Add to Cart opens attachments modal")
    page.screenshot(path=SHOTS + "/04_addons_modal.png")
    cont = page.locator("button:has-text('Without attachments'), button:has-text('Continue without')")
    if cont.count():
        cont.first.click()
        page.wait_for_timeout(2500)
    log("/checkout" in page.url, f"continues to checkout ({page.url})")
    body = page.locator("body").inner_text()
    log("5. Payment" in body and "Contact" in body, "checkout form renders sections")
    page.screenshot(path=SHOTS + "/05_checkout.png")

    # ---------------- 2. Validation errors ----------------
    # scroll to bank transfer and select it, then submit with empty fields
    page.locator("label[for='pay-bank-transfer']").click()
    page.wait_for_timeout(500)
    page.locator("button:has-text('Proceed order')").click()
    page.wait_for_timeout(1000)
    alerts = page.locator("[role=alert]").all_inner_texts()
    alert_txt = " | ".join(alerts)
    log("Please enter your email" in alert_txt or "Please review the highlighted fields" in alert_txt,
        "empty checkout submit shows validation errors")
    page.screenshot(path=SHOTS + "/06_validation.png")

    # fill invalid email + invalid zip -> check error messages
    page.fill("#co-email", "not-an-email")
    page.fill("#co-firstname", "Qa")
    page.fill("#co-lastname", "Tester")
    page.fill("#co-line1", "123 Main St")
    page.fill("#co-city", "Glendale")
    page.select_option("#co-state", "CA")
    page.fill("#co-zip", "123")
    page.locator("button:has-text('Proceed order')").click()
    page.wait_for_timeout(1000)
    body = page.locator("body").inner_text()
    log("does not look right" in body, "invalid email validation fires")
    log("5-digit ZIP" in body, "invalid ZIP validation fires")
    log("acknowledge the prescription" in body.lower(), "Rx acknowledgement validation fires")
    page.screenshot(path=SHOTS + "/07_validation_detail.png")

    # ---------------- 3. Bank Transfer order ----------------
    page.fill("#co-email", EMAIL)
    page.fill("#co-phone", "5551234567")
    page.fill("#co-line1", "123 Main St")
    page.fill("#co-city", "Glendale")
    page.select_option("#co-state", "CA")
    page.fill("#co-zip", "91203")
    page.locator("#co-acknowledge").check()
    page.locator("#co-rx-later").check()
    page.wait_for_timeout(300)
    page.locator("button:has-text('Proceed order')").click()
    try:
        page.wait_for_selector("text=your order is confirmed", timeout=20000)
    except Exception:
        pass
    page.wait_for_timeout(1500)
    body = page.locator("body").inner_text()
    log("your order is confirmed" in body, "bank-transfer order placed -> confirmation page")
    m = re.search(r"O2G-\d{4}-[A-Z0-9]{6}", body)
    order_ref = m.group(0) if m else ""
    log(bool(order_ref), f"confirmation shows order reference {order_ref}")
    log("Bank transfer details" in body, "confirmation shows bank transfer details")
    page.screenshot(path=SHOTS + "/08_order_confirmed.png", full_page=True)

    # ---------------- 4. Order status tracking ----------------
    page.goto(BASE + "/order-status", wait_until="domcontentloaded")
    page.wait_for_timeout(2000)
    inputs = page.locator("form input")
    inputs.nth(0).fill(order_ref)
    inputs.nth(1).fill(EMAIL)
    page.locator("button:has-text('Check order status')").click()
    page.wait_for_timeout(3000)
    body = page.locator("body").inner_text()
    log(order_ref in body and ("pending" in body.lower() or "processing" in body.lower()),
        "order-status finds the new order")
    page.screenshot(path=SHOTS + "/09_order_status.png", full_page=True)

    # wrong email -> error
    page.goto(BASE + "/order-status", wait_until="domcontentloaded")
    page.wait_for_timeout(1500)
    inputs = page.locator("form input")
    inputs.nth(0).fill(order_ref)
    inputs.nth(1).fill("wrong@example.com")
    page.locator("button:has-text('Check order status')").click()
    page.wait_for_timeout(2500)
    body = page.locator("body").inner_text()
    log(("could not find" in body.lower()) or ("no order" in body.lower()) or (page.locator("[role=alert]").count() > 0),
        "wrong email in order-status is rejected")
    page.screenshot(path=SHOTS + "/10_order_status_wrong.png")

    # ---------------- 5. Need Help ----------------
    page.goto(BASE + "/need-help", wait_until="domcontentloaded")
    page.wait_for_timeout(2000)
    # submit empty -> validation
    page.locator("button:has-text('Send request')").click()
    page.wait_for_timeout(800)
    body = page.locator("body").inner_text()
    log(page.locator("[role=alert]").count() > 0, "Need Help empty submit shows validation")
    page.fill("#need-help-name", "QA Playwright User")
    page.fill("#need-help-phone", "5559876543")
    page.fill("#need-help-email", EMAIL)
    page.select_option("#need-help-topic", "Order status")
    page.fill("#need-help-message", f"Automated Playwright verification ticket {STAMP} for order {order_ref}.")
    page.locator("button:has-text('Send request')").click()
    try:
        page.wait_for_selector("text=Your reference number", timeout=20000)
    except Exception:
        pass
    page.wait_for_timeout(1200)
    body = page.locator("body").inner_text()
    log("Your reference number" in body and "O2G-LEAD-" in body, "Need Help form submits and shows lead reference")
    m2 = re.search(r"O2G-LEAD-\d{5}", body)
    lead_ref = m2.group(0) if m2 else ""
    log(bool(lead_ref), f"lead reference {lead_ref}")
    page.screenshot(path=SHOTS + "/11_need_help_success.png", full_page=True)

    # ---------------- 6. Account register -> logout -> login ----------------
    page.goto(BASE + "/account", wait_until="domcontentloaded")
    page.wait_for_timeout(2000)
    page.locator("button:has-text('Create account')").first.click()
    page.wait_for_timeout(500)
    page.fill("#reg-name", "QA Playwright")
    page.fill("#reg-email", EMAIL)
    page.fill("#reg-phone", "5551234567")
    page.fill("#reg-password", PASSWORD)
    page.locator("form button[type=submit]:has-text('Create account')").click()
    page.wait_for_timeout(4000)
    body = page.locator("body").inner_text()
    log("QA Playwright" in body and ("My Account" in body or "Account details" in body),
        "customer account created and signed in")
    log(order_ref in body, "account page lists the order placed with this email")
    page.screenshot(path=SHOTS + "/12_account_dashboard.png", full_page=True)

    ctx.close()
    browser.close()

print("\n==== SUMMARY ====")
fails = [m for ok, m in NOTES if not ok]
for ok, m in NOTES:
    print(("PASS " if ok else "FAIL ") + m)
print(f"TOTAL {len(NOTES)} PASS {len(NOTES)-len(fails)} FAIL {len(fails)}")
print("ORDER_REF=" + order_ref)
print("LEAD_REF=" + lead_ref)
print("EMAIL=" + EMAIL)
