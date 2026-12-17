import pathlib
files = [
 "package.json", "src/test/admin-panel.test.tsx", "src/test/app-routing.test.tsx",
 "src/test/cart-duplicate.test.tsx", "src/test/checkout-bank.test.tsx",
 "src/lib/admin-client.ts", "src/components/admin/AdminShell.tsx",
 "src/components/site/Header.tsx", "src/components/site/Footer.tsx",
 "src/components/site/Blocks.tsx", "src/components/site/Reviews.tsx",
 "src/components/site/ProductCard.tsx", "src/components/site/AddOnsModal.tsx",
 "src/components/site/CartDrawer.tsx", "src/components/site/BankTransferPanel.tsx",
 "src/components/site/ContactForm.tsx", "src/components/site/DuplicatePrompt.tsx",
 "src/routes/index.tsx", "src/routes/shop.tsx", "src/routes/products/$slug.tsx",
 "src/routes/brands/index.tsx", "src/routes/brands/$slug.tsx", "src/routes/compare.tsx",
 "src/routes/blog/index.tsx", "src/routes/survey.tsx", "src/routes/contact.tsx",
 "src/routes/checkout.tsx", "src/routes/admin.tsx", "src/routes/admin/index.tsx",
 "src/routes/admin/dashboard.tsx", "src/routes/admin/products.tsx",
 "src/routes/admin/accessories.tsx", "src/routes/admin/orders.tsx",
 "src/routes/admin/users.tsx", "src/routes/admin/orders.tsx",
 "src/lib/admin.server.ts", "src/lib/admin-types.ts",
]
for f in files:
    p = pathlib.Path(f)
    if p.exists():
        lines = p.read_text(encoding="utf-8").count("\n") + 1
        print(f"{lines:5d} {f}")
    else:
        print(f"  --- {f} MISSING")
