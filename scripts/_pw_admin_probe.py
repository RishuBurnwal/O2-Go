"""E2E smoke probe: admin login + leads page click diagnostics (Playwright, headless)."""
from playwright.sync_api import sync_playwright

BASE = "https://o2gohub.com"


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))

        page.goto(BASE + "/admin", wait_until="networkidle", timeout=60000)
        page.fill("#admin-username", "admin")
        page.fill("#admin-password", "admin")
        page.click("button[type=submit]")
        page.wait_for_url("**/admin/dashboard", timeout=30000)
        print("LOGIN_OK", page.url)

        page.goto(BASE + "/admin/leads", wait_until="networkidle", timeout=60000)
        page.wait_for_selector("table tbody tr", timeout=30000)
        rows = page.locator("table tbody tr").count()
        print("LEADS_ROWS", rows)

        # click Won tab -> should switch filter and show empty state
        page.get_by_role("button", name="Won 0").click()
        page.wait_for_timeout(600)
        body = page.locator("table tbody").inner_text()
        print("WON_TAB_TEXT", " ".join(body.split())[:120])

        # click first Open button -> modal should appear
        page.get_by_role("button", name="All 3").click()
        page.wait_for_timeout(300)
        page.get_by_role("button", name="Open", exact=True).first.click()
        page.wait_for_timeout(600)
        dialog = page.locator("[role=dialog]")
        print("MODAL_VISIBLE", dialog.count() > 0, "|", dialog.first.inner_text().splitlines()[0] if dialog.count() else "")

        print("CONSOLE_ERRORS", errors[:10])
        browser.close()


if __name__ == "__main__":
    main()
