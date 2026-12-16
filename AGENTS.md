## Storefront
- Sample catalog, brands, posts and store contact info live in src/lib/catalog.ts; pages read from it so it can later be swapped for a database. Why: one source for every page.
- Shared storefront UI lives in src/components/site/ (Header, Footer, ProductCard, Blocks, Section); reuse it instead of duplicating sections. Why: consistent premium look.
- Cart is a client-only count context for now (UI phase). Why: user asked for UI first.