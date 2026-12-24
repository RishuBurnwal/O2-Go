import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  BatteryCharging,
  BatteryFull,
  BookOpen,
  Briefcase,
  Cable,
  Check,
  ChevronRight,
  CircleCheck,
  Feather,
  Filter,
  Gauge,
  Package,
  PackageCheck,
  Phone,
  Play,
  PlugZap,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Star,
  Truck,
  VolumeX,
  Wind,
} from "lucide-react";
import { toast } from "sonner";
import { brandName, hydrateCatalog, money, products, store, useCatalogVersion } from "@/lib/catalog";
import { ProductCard } from "@/components/site/ProductCard";
import { SectionHeading } from "@/components/site/Section";
import { Crumbs } from "@/components/site/Blocks";
import { Reviews } from "@/components/site/Reviews";
import { useCart } from "@/components/site/cart";
import { cn } from "@/lib/utils";

const SITE_URL = "https://o2gohub.com";

function schemaAvailability(p: { stockStatus?: string; inventoryBehavior?: string }): string {
  const inv = p.inventoryBehavior ?? "supplier_on_demand";
  if (inv === "discontinued" || p.stockStatus === "unavailable") return "https://schema.org/OutOfStock";
  if (inv === "preorder") return "https://schema.org/PreOrder";
  if (inv === "backorder" || p.stockStatus === "backorder") return "https://schema.org/BackOrder";
  return "https://schema.org/InStock";
}

export const Route = createFileRoute("/products/$slug")({
  loader: async ({ params }) => {
    // Wait for the DB catalog so products added/published in the admin panel resolve on direct URLs.
    await hydrateCatalog();
    const product = products.find((p) => p.slug === params.slug);
    if (!product) throw notFound();
    return { product };
  },
  head: ({ loaderData }) => {
    const p = loaderData?.product;
    const t = p ? `${p.fullName}` : "Product";
    const d = p
      ? `${p.name}: ${p.weight} lb, ${p.battery}, ${p.settings} settings. ${p.tagline}`
      : "Oxygen concentrator";
    const seoTitle = p?.seoTitle?.trim();
    const seoDescription = p?.seoDescription?.trim();
    const canonicalHref = !p
      ? ""
      : p.canonicalPolicy === "none"
        ? ""
        : p.canonicalPolicy === "parent"
          ? `${SITE_URL}/shop`
          : `${SITE_URL}/products/${p.slug}`;
    const jsonLd = p
      ? JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Product",
          name: p.fullName,
          ...(p.sku ? { sku: p.sku } : {}),
          ...(p.gtin ? { gtin: p.gtin } : {}),
          ...(p.mpn ? { mpn: p.mpn } : {}),
          ...(p.brand ? { brand: { "@type": "Brand", name: p.brand } } : {}),
          description: seoDescription || p.description,
          image: p.image
            ? p.image.startsWith("http")
              ? p.image
              : `${SITE_URL}${p.image}`
            : undefined,
          offers: {
            "@type": "Offer",
            price: p.price,
            priceCurrency: "USD",
            availability: schemaAvailability(p),
            ...(canonicalHref ? { url: canonicalHref } : {}),
          },
        })
      : "";
    return {
      ...(canonicalHref ? { links: [{ rel: "canonical", href: canonicalHref }] } : {}),
      ...(jsonLd ? { scripts: [{ type: "application/ld+json", children: jsonLd }] } : {}),
      meta: [
        { title: seoTitle || `${t} | ${store.seoTitleSuffix || "O2 Go"}` },
        { name: "description", content: seoDescription || d },
        { property: "og:title", content: seoTitle || t },
        { property: "og:description", content: seoDescription || d },
        { property: "og:type", content: "product" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(p?.indexStatus === "noindex" ? [{ name: "robots", content: "noindex" }] : []),
      ],
    };
  },
  notFoundComponent: () => (
    <div className="container-x py-24 text-center">
      <h1 className="text-3xl font-bold text-navy">Product not found</h1>
      <Link to="/shop" className="mt-4 inline-block font-semibold text-primary">
        Browse all products
      </Link>
    </div>
  ),
  errorComponent: () => (
    <div className="container-x py-24 text-center text-navy">
      Something went wrong loading this product.
    </div>
  ),
  component: ProductPage,
});

/** True when a box-content line refers to the concentrator itself (not an accessory). */
const isDeviceItem = (item: string) => /concentrator|device|unit/i.test(item);

/** Short, human caption for an item in the box. */
function includedCaption(item: string) {
  const s = item.toLowerCase();
  if (/concentrator|device|unit/.test(s)) return "Your concentrator, ready to use";
  if (/battery/.test(s)) return "Rechargeable power for life on the go";
  if (/ac power|power supply|adapter|charger/.test(s)) return "Plugs into any standard wall outlet";
  if (/\bdc\b|mobile power|cable|cord/.test(s)) return "Charge from a car or boat outlet";
  if (/carry bag|backpack|case/.test(s)) return "Padded, hands-free transport";
  if (/cannula|tubing/.test(s)) return "Soft, latex-free nasal cannula";
  if (/manual|guide|documentation/.test(s)) return "Setup, care and travel guidance";
  if (/filter/.test(s)) return "Keeps airflow clean and efficient";
  return "Included with your purchase";
}

/** Meaningful lucide icon for an accessory in the box. */
function IncludedItemIcon({ item }: { item: string }) {
  const s = item.toLowerCase();
  if (/battery/.test(s))
    return <BatteryCharging className="size-9 text-primary" strokeWidth={1.5} aria-hidden />;
  if (/ac power|power supply|adapter|charger/.test(s))
    return <PlugZap className="size-9 text-primary" strokeWidth={1.5} aria-hidden />;
  if (/\bdc\b|mobile power|cable|cord/.test(s))
    return <Cable className="size-9 text-primary" strokeWidth={1.5} aria-hidden />;
  if (/carry bag|backpack|case/.test(s))
    return <Briefcase className="size-9 text-primary" strokeWidth={1.5} aria-hidden />;
  if (/cannula|tubing/.test(s))
    return <Wind className="size-9 text-primary" strokeWidth={1.5} aria-hidden />;
  if (/manual|guide|documentation/.test(s))
    return <BookOpen className="size-9 text-primary" strokeWidth={1.5} aria-hidden />;
  if (/filter/.test(s))
    return <Filter className="size-9 text-primary" strokeWidth={1.5} aria-hidden />;
  return <Package className="size-9 text-primary" strokeWidth={1.5} aria-hidden />;
}

function ProductPage() {
  useCatalogVersion();
  const { product: loaded } = Route.useLoaderData();
  // Re-resolve from the live catalog so DB hydration updates pricing/copy.
  const p = products.find((candidate) => candidate.slug === loaded.slug) ?? loaded;
  const { addProduct, openCart } = useCart();
  const [batteryId, setBatteryId] = useState(p.batteryOptions[0]?.id ?? "standard");
  const [img, setImg] = useState(0);
  const [faqOpen, setFaqOpen] = useState<number | null>(0);
  const option = p.batteryOptions.find((o) => o.id === batteryId) ??
    p.batteryOptions[0] ?? { id: "standard", label: "Standard Battery", price: p.price };
  const price = option.price;
  // Stock status + inventory behavior come from the catalog (products.stock_status / inventory_behavior).
  const stockStatus = p.stockStatus ?? "available";
  const inventoryBehavior = p.inventoryBehavior ?? "supplier_on_demand";
  const discontinued = inventoryBehavior === "discontinued";
  const outOfStock = stockStatus === "unavailable" || discontinued;
  const stockLabel = discontinued
    ? "Discontinued"
    : stockStatus === "unavailable"
      ? "Out of stock"
      : stockStatus === "lead_time"
        ? "Lead time"
        : inventoryBehavior === "preorder"
          ? "Preorder"
          : stockStatus === "backorder" || inventoryBehavior === "backorder"
            ? "Backorder"
            : "In stock";
  // `model` is derived from the manufacturer name and can carry a leading ® / ™.
  const modelName = p.model.replace(/^[®™\s]+/, "").trim() || p.model;
  const addToCart = () => {
    if (outOfStock) return false;
    const added = addProduct(p, { batteryLabel: option.label, batteryOptionId: option.id, price });
    if (added) toast.success(`${p.name} added to cart`);
    return added;
  };
  const stats = [
    { i: Feather, v: `${p.weight} lb`, l: "Lightweight design" },
    { i: BatteryFull, v: p.battery, l: "Battery life" },
    { i: Gauge, v: p.settings, l: "Pulse flow settings" },
    { i: VolumeX, v: p.noise, l: "Quiet operation" },
  ];
  const productFaqs = [
    {
      q: `Do I need a prescription for the ${p.name}?`,
      a: `Yes. The ${p.name} is a prescription medical device in the USA. You can place your order first and send your prescription afterward — our team will guide you through every step.`,
    },
    {
      q: "How fast does shipping and prescription verification work?",
      a: `In-stock orders ship free within 1 business day after your prescription is verified. Most prescriptions are verified within 1–2 business days, and our specialists keep you updated by email.`,
    },
    {
      q: `What does the warranty cover on the ${modelName}?`,
      a: `Warranty is ${p.warranty} on the concentrator and covers manufacturer defects in parts and labor. Consumable accessories such as batteries, filters and cannulas carry their own limited coverage.`,
    },
    {
      q: `How long does the ${option.label.toLowerCase()} last and how do I charge it?`,
      a: `Runtime is ${p.battery} per charge with the ${option.label.toLowerCase()}. Recharge it with the included AC power supply at home or the DC mobile cable in your car, and top it up between trips.`,
    },
    {
      q: "What is your return policy?",
      a: `The ${modelName} can be returned within 30 days of delivery in like-new, unused condition with its original packaging. Contact our team for a return authorization before shipping the device back.`,
    },
    {
      q: p.faa
        ? `Can I bring the ${p.name} on a plane?`
        : `Is the ${p.name} for home use or travel?`,
      a: p.faa
        ? `Yes. The ${modelName} is FAA-compliant and accepted for in-cabin use on most major airlines. Carry it on, keep spare batteries in your carry-on, and notify your airline in advance as required.`
        : `This model is designed primarily for home use. If you plan to fly, ask our specialists about an FAA-compliant travel concentrator and the right battery setup for your trip.`,
    },
  ];
  return (
    <>
      <div className="container-x py-8">
        <Crumbs items={[{ label: "Shop", to: "/shop" }, { label: p.name }]} />
        <div className="mt-6 grid items-start gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <div className="min-w-0">
            <div className="card-soft relative aspect-[3/2] w-full overflow-hidden bg-white">
              <img
                key={img}
                src={p.gallery[img] ?? p.image}
                alt={`${p.fullName} — image ${img + 1}`}
                fetchPriority="high"
                className="size-full object-contain p-6 animate-fade-in md:p-8"
              />
              {p.badge && (
                <span className="absolute left-4 top-4 rounded-full bg-highlight px-3 py-1 text-sm font-bold text-primary-foreground">
                  {p.badge}
                </span>
              )}
            </div>
            <div className="mt-3 flex justify-start gap-2 overflow-x-auto pb-1">
              {p.gallery.map((g, i) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setImg(i)}
                  aria-label={`Show image ${i + 1} of ${p.gallery.length}: ${p.name}`}
                  aria-pressed={img === i}
                  className={cn(
                    "aspect-square w-[10%] min-w-14 shrink-0 overflow-hidden rounded-lg border-2 bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                    img === i ? "border-primary" : "border-border hover:border-primary/40",
                  )}
                >
                  <img src={g} alt="" loading="lazy" className="size-full object-contain p-0.5" />
                </button>
              ))}
              <button
                type="button"
                onClick={() => toast("Product video coming soon")}
                aria-label={`Watch the ${p.name} product video`}
                className="grid aspect-square w-[10%] min-w-14 shrink-0 place-items-center rounded-lg bg-navy text-navy-foreground transition-colors hover:bg-navy/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <Play className="size-5" aria-hidden />
              </button>
            </div>
          </div>

          <div className="min-w-0">
            <Link
              to="/brands/$slug"
              params={{ slug: p.brand }}
              className="text-sm font-bold uppercase tracking-wider text-primary hover:underline"
            >
              {brandName(p.brand)}
            </Link>
            <h1 className="mt-1 text-3xl font-extrabold leading-tight text-navy md:text-4xl">
              {p.fullName}
            </h1>
            <p className="mt-2 text-sm font-semibold text-muted-foreground">SKU {p.sku}</p>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
              <span className="inline-flex items-center gap-1 font-bold text-navy">
                <span className="flex text-success">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="size-4 fill-current" strokeWidth={0} />
                  ))}
                </span>
                ({p.reviewCount} reviews)
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold",
                  outOfStock
                    ? "bg-red-100 text-red-700"
                    : "bg-mint text-accent-foreground",
                )}
              >
                <Check className="size-4" />
                {stockLabel}
              </span>
            </div>
            <p className="mt-4 whitespace-pre-line text-muted-foreground">{p.description}</p>

            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {[
                `Only ${p.weight} lb`,
                p.battery,
                `${p.settings} settings`,
                p.faa ? "FAA compliant for travel" : "Continuous flow",
              ].map((t) => (
                <li key={t} className="flex items-center gap-2 text-sm font-medium text-navy">
                  <CircleCheck className="size-4 shrink-0 text-success" />
                  {t}
                </li>
              ))}
            </ul>

            <div className="card-soft mt-6 p-5 md:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="flex items-baseline gap-2 text-3xl font-extrabold tabular-nums text-navy md:text-4xl">
                    {money(price)}
                    {p.compareAtPrice != null && (
                      <span className="text-base font-semibold text-muted-foreground line-through">
                        {money(p.compareAtPrice)}
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Free shipping · Prescription required
                  </p>
                  {p.purchaseLimit != null && p.purchaseLimit > 0 && (
                    <p className="text-xs font-semibold text-muted-foreground">
                      Limit {p.purchaseLimit} per order
                    </p>
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky px-3 py-1 text-xs font-bold text-primary">
                  <Truck className="size-4" />
                  Ships in 1 day
                </span>
              </div>

              <p className="mt-5 font-bold text-navy">Choose your battery</p>
              <div
                className={cn(
                  "mt-3 grid gap-3",
                  p.batteryOptions.length > 2 ? "grid-cols-3" : "grid-cols-2",
                )}
              >
                {p.batteryOptions.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setBatteryId(o.id)}
                    aria-pressed={batteryId === o.id}
                    className={cn(
                      "rounded-xl border-2 p-3 text-left transition-colors",
                      batteryId === o.id
                        ? "border-primary bg-sky"
                        : "border-border hover:border-primary/40",
                    )}
                  >
                    <p className="text-sm font-bold text-navy">{o.label}</p>
                    <p className="text-sm tabular-nums text-muted-foreground">{money(o.price)}</p>
                  </button>
                ))}
              </div>

              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={addToCart}
                  disabled={outOfStock}
                  className="flex h-13 flex-1 items-center justify-center gap-2 rounded-xl bg-success text-lg font-bold text-success-foreground hover:bg-success/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ShoppingCart className="size-5" />
                  {outOfStock ? "Out of stock" : "Add to Cart"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (addToCart()) openCart();
                  }}
                  className="h-13 rounded-xl bg-sky px-5 font-bold text-primary hover:bg-secondary"
                >
                  Buy Now
                </button>
              </div>

              <a
                href={store.phoneHref}
                className="mt-3 flex items-center justify-between rounded-xl border border-border p-3.5 hover:border-primary"
              >
                <span className="flex items-center gap-3">
                  <Phone className="size-5 text-primary" />
                  <span>
                    <span className="block text-xs text-muted-foreground">
                      Questions? Talk to a specialist
                    </span>
                    <span className="font-bold text-navy">{store.phone}</span>
                  </span>
                </span>
                <ChevronRight className="size-5 text-muted-foreground" />
              </a>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 text-sm font-medium text-navy">
              {[
                { i: Truck, t: "Free shipping" },
                { i: ShieldCheck, t: "Rx verification" },
                { i: PackageCheck, t: "30-day returns" },
              ].map((x) => (
                <span key={x.t} className="flex items-center gap-2">
                  <x.i className="size-5 shrink-0 text-primary" strokeWidth={1.6} />
                  {x.t}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="container-x py-10">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {stats.map((s, i) => (
            <div
              key={s.l}
              className="card-soft p-5 text-center animate-fade-up"
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <s.i className="mx-auto size-8 text-primary" strokeWidth={1.6} />
              <p className="mt-2 text-lg font-extrabold leading-tight text-navy">{s.v}</p>
              <p className="text-sm text-muted-foreground">{s.l}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-canvas py-14">
        <div className="container-x">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-bold uppercase tracking-wider text-success">
                What's included
              </p>
              <h2 className="mt-2 text-3xl font-extrabold text-navy">
                What's Included with the {modelName}
              </h2>
              <p className="mt-3 max-w-2xl text-muted-foreground">
                The {option.label.toLowerCase()} is included at this price. Every {modelName} ships
                with the genuine accessories below, ready to use out of the box.
              </p>
            </div>
            <button
              type="button"
              onClick={addToCart}
              disabled={outOfStock}
              className="hidden shrink-0 items-center justify-center gap-2 rounded-xl bg-success px-5 py-3 font-bold text-success-foreground hover:bg-success/90 disabled:cursor-not-allowed disabled:opacity-50 sm:inline-flex"
            >
              <ShoppingCart className="size-5" />
              {outOfStock ? "Out of stock" : `Add to Cart · ${money(price)}`}
            </button>
          </div>

          <div className="mt-8 flex justify-start gap-4 overflow-x-auto pb-3">
            {p.included.map((item, i) => (
              <article
                key={item}
                className="card-soft flex w-[75%] shrink-0 snap-start flex-col overflow-hidden animate-fade-up sm:w-[46%] md:w-[31%] lg:w-[22%] xl:w-[13%]"
                style={{ animationDelay: `${i * 50}ms` }}
              >
                <div className="grid aspect-square place-items-center bg-white p-4">
                  {isDeviceItem(item) ? (
                    <img
                      src={p.gallery[0] ?? p.image}
                      alt={`${p.name} included in the box`}
                      loading="lazy"
                      className="size-full object-contain"
                    />
                  ) : (
                    <span className="grid size-16 place-items-center rounded-full bg-sky">
                      <IncludedItemIcon item={item} />
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="text-sm font-bold leading-snug text-navy">{item}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {includedCaption(item)}
                  </p>
                </div>
              </article>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Need an extra battery, carry backpack or replacement filters? Add them at checkout.
          </p>
        </div>
      </section>

      <section className="container-x py-14">
        <SectionHeading align="left" title="Specifications" />
        <div className="card-soft divide-y divide-border">
          {[
            ["Brand", brandName(p.brand)],
            ["Model", p.name],
            ["SKU", p.sku],
            ["Oxygen delivery", p.delivery],
            ["Weight", `${p.weight} lb`],
            ["Dimensions", p.dimensions],
            ["Flow settings", p.settings],
            ["Battery", `${option.label} · ${p.battery}`],
            ["Noise level", p.noise],
            ["Warranty", p.warranty],
            ["FAA compliant", p.faa ? "Yes" : "No"],
          ].map(([k, v]) => (
            <div key={k} className="grid grid-cols-2 px-6 py-3.5">
              <span className="text-muted-foreground">{k}</span>
              <span className="font-semibold text-navy">{v}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="container-x pb-14">
        <SectionHeading
          align="left"
          title="You may also like"
          action={
            <Link to="/survey" className="text-sm font-semibold text-primary">
              Not sure? Take the quiz
            </Link>
          }
        />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products
            .filter((x) => x.slug !== p.slug)
            .slice(0, 4)
            .map((x) => (
              <ProductCard key={x.slug} p={x} />
            ))}
        </div>
      </section>

      <Reviews />

      <section id="product-faq" className="bg-canvas py-14">
        <div className="container-x">
          <div className="max-w-2xl">
            <p className="text-sm font-bold uppercase tracking-wider text-success">Product FAQ</p>
            <h2 className="mt-2 text-3xl font-extrabold text-navy">
              Questions about the {modelName}?
            </h2>
            <p className="mt-3 text-muted-foreground">
              Product-specific answers on prescriptions, shipping, warranty, battery care, returns
              and travel.
            </p>
          </div>
          <div className="mt-8 grid gap-3 md:grid-cols-2">
            {productFaqs.map((f, i) => (
              <div key={f.q} className="card-soft self-start">
                <button
                  type="button"
                  onClick={() => setFaqOpen(faqOpen === i ? null : i)}
                  aria-expanded={faqOpen === i}
                  aria-controls={`product-faq-panel-${i}`}
                  id={`product-faq-trigger-${i}`}
                  className="flex w-full items-center justify-between gap-4 p-5 text-left font-semibold text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  {f.q}
                  <Plus
                    className={cn(
                      "size-5 shrink-0 text-primary transition-transform",
                      faqOpen === i && "rotate-45",
                    )}
                    aria-hidden
                  />
                </button>
                {faqOpen === i && (
                  <p
                    id={`product-faq-panel-${i}`}
                    role="region"
                    aria-labelledby={`product-faq-trigger-${i}`}
                    className="px-5 pb-5 text-muted-foreground"
                  >
                    {f.a}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-border bg-background p-3 lg:hidden">
        <span className="text-xl font-extrabold tabular-nums text-navy">{money(price)}</span>
        <button
          type="button"
          onClick={addToCart}
          disabled={outOfStock}
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-success font-bold text-success-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ShoppingCart className="size-5" />
          {outOfStock ? "Out of stock" : "Add to Cart"}
        </button>
      </div>
    </>
  );
}
