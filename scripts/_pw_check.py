from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    try:
        b = p.chromium.launch(headless=True)
        print("CHROMIUM_OK", b.version)
        b.close()
    except Exception as e:
        print("CHROMIUM_ERR", e)
