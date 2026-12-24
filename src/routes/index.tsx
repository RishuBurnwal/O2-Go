// deploy-pipeline-check: automated deploy verification (harmless comment)
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Check, ClipboardCheck, FileUp, Headphones, PackageSearch, Phone, ShieldCheck, ShoppingCart, Sparkles, Truck, BatteryCharging } from "lucide-react";
const hero = { url: "/images/senior-couple-lake-oximeter.jpg" };
const heroWords: { text: string; accent?: boolean }[] = [
  { text: "Portable" },
  { text: "Oxygen" },
  { text: "for" },
  { text: "Home," },
  { text: "Mobility" },
  { text: "and", accent: true },
  { text: "Travel", accent: true },
];
import { brands, money, posts, products, store, brandName, useCatalogVersion } from "@/lib/catalog";
import { ProductCard } from "@/components/site/ProductCard";
import { IconBubble, SectionHeading } from "@/components/site/Section";
import { CallBanner, TrustStrip } from "@/components/site/Blocks";
import { Reviews } from "@/components/site/Reviews";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Portable Oxygen Concentrators for Home & Travel | O2 Go" },
      { name: "description", content: "Compare portable oxygen concentrators from Inogen, OxyGo, CAIRE and ARYA by weight, battery life and settings. Free shipping and expert help." },
      { property: "og:title", content: "Portable Oxygen Concentrators | O2 Go" },
      { property: "og:description", content: "Compare and buy portable oxygen concentrators with expert guidance." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  useCatalogVersion();
  const portable = products.filter((p) => p.type === "Portable");
  return (
    <>
      <section className="relative overflow-hidden bg-sky">
        <img src={hero.url} alt="Senior couple walking by a lake with a portable oxygen concentrator" fetchPriority="high" className="absolute inset-0 size-full object-cover object-[70%_center]" />
        <div className="absolute inset-0 bg-linear-to-b from-background/95 via-background/85 to-background/40 md:bg-linear-to-r md:from-background md:via-background/75 md:to-transparent" />
        <div className="container-x relative pb-28 pt-14 md:pb-32 md:pt-20">
          <div className="max-w-xl">
            <span className="inline-flex animate-fade-up items-center gap-2 rounded-full bg-mint px-3 py-1 text-sm font-semibold text-accent-foreground"><Sparkles className="size-4" /> 2026 models now in stock</span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] text-navy md:text-[3.4rem]">
              {heroWords.flatMap((w, i) => {
                const word = (
                  <span
                    key={w.text}
                    className={cn("inline-block animate-reveal", w.accent && "text-primary")}
                    style={{ animationDelay: `${90 + i * 70}ms` }}
                  >
                    {w.text}
                  </span>
                );
                // Real spaces between the spans keep normal line wrapping on small screens.
                return i < heroWords.length - 1 ? [word, " "] : [word];
              })}
            </h1>
            <p className="mt-5 animate-fade-up text-lg text-muted-foreground" style={{ animationDelay: "560ms" }}>Compare concentrators from Inogen, OxyGo, CAIRE and ARYA by weight, battery life, oxygen settings and portability — with a real specialist one call away.</p>
            <div className="mt-8 flex animate-fade-up flex-wrap gap-3" style={{ animationDelay: "640ms" }}>
              <Link to="/compare" className="inline-flex h-13 items-center gap-2 rounded-xl bg-primary px-7 font-semibold text-primary-foreground shadow-card hover:bg-primary/90">Compare Concentrators <ArrowRight className="size-4" /></Link>
              <a href={store.phoneHref} className="inline-flex h-13 items-center gap-2 rounded-xl border-2 border-primary/25 bg-background px-6 font-semibold text-primary hover:border-primary"><Phone className="size-4" /> Call {store.phone}</a>
              <Link to="/order-status" className="inline-flex h-13 items-center gap-2 rounded-xl border-2 border-primary/25 bg-background px-6 font-semibold text-primary hover:border-primary"><PackageSearch className="size-4" /> Check Order Status</Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-navy">
              {["FAA-compliant models", "Prescription help", "Free US shipping"].map((t) => <li key={t} className="inline-flex items-center gap-1.5"><Check className="size-4 text-success" />{t}</li>)}
            </ul>
          </div>
        </div>
      </section>
      <div className="container-x relative z-10 -mt-20"><TrustStrip /></div>

      <Finder />

      <section className="container-x py-16">
        <div className="reveal-block animate-fade-up reveal-delay-1">
          <SectionHeading align="left" title="Best Selling Portable Concentrators" action={<Link to="/shop" className="inline-flex items-center gap-1 font-semibold text-primary">View all products <ArrowRight className="size-4" /></Link>} />
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">{portable.slice(0, 4).map((p) => <ProductCard key={p.slug} p={p} />)}</div>
      </section>

      <section className="bg-canvas py-20">
        <div className="container-x">
          <div className="reveal-block animate-fade-up reveal-delay-2">
            <SectionHeading title="How Ordering Works" sub="Four simple steps from choosing your device to oxygen at your door." />
          </div>
          <div className="grid gap-8 md:grid-cols-4">
            {[
              { i: ShoppingCart, t: "Choose a Concentrator", d: "Browse and compare models that fit your needs." },
              { i: ClipboardCheck, t: "Place Your Order", d: "Order online or with help from our oxygen experts." },
              { i: FileUp, t: "Submit Prescription", d: "Upload it, email it, or have your doctor send it." },
              { i: Truck, t: "Verification & Shipping", d: "We verify and ship your order securely." },
            ].map((s, n) => (
              <div key={s.t} className="relative flex flex-col items-center text-center">
                <IconBubble><s.i className="size-7" strokeWidth={1.6} /></IconBubble>
                {n < 3 && <ArrowRight className="absolute left-[calc(50%+56px)] top-5 hidden size-6 text-primary/40 md:block" />}
                <p className="mt-5 inline-flex items-center gap-2 font-bold text-navy"><span className="grid size-6 place-items-center rounded-full bg-success text-xs text-success-foreground">{n + 1}</span>{s.t}</p>
                <p className="mt-2 max-w-[15rem] text-sm text-muted-foreground">{s.d}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 text-center sm:flex-row">
            <p className="text-sm font-medium text-muted-foreground">Already placed an order?</p>
            <Link to="/order-status" className="inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-6 font-semibold text-primary-foreground shadow-card hover:bg-primary/90"><PackageSearch className="size-4" /> Check Order Status <ArrowRight className="size-4" /></Link>
          </div>
        </div>
      </section>

      <section className="container-x py-20">
        <div className="reveal-block animate-fade-up reveal-delay-2">
          <SectionHeading title="Shop by Trusted Brands" sub="Genuine devices from the names clinicians recommend." />
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          {brands.map((b) => (
            <Link key={b.slug} to="/brands/$slug" params={{ slug: b.slug }} className="card-soft lift flex h-28 flex-col items-center justify-center gap-1 p-4 text-center">
              <span className="font-display text-xl font-extrabold text-navy">{b.name}</span>
              <span className="text-xs font-semibold text-primary">Shop {b.name.split(" ")[0]} →</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="container-x pb-20">
        <div className="reveal-block animate-fade-up reveal-delay-3">
          <div className="mb-10 flex flex-col items-center text-center">
            <div className="max-w-2xl">
              <h2 className="text-[32px] font-extrabold text-navy md:text-[36.4px]">Compare Popular Concentrators</h2>
              <span className="mx-auto mt-3 block h-1 w-12 rounded-full bg-success" />
            </div>
          </div>
        </div>
        <div className="card-soft overflow-x-auto">
          <table className="w-full min-w-[720px] text-base">
            <thead className="bg-navy text-left text-navy-foreground"><tr>{["Product", "Price", "Weight", "Settings", "Battery", "Warranty"].map((h) => <th key={h} className="px-5 py-4 font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {portable.map((p) => (
                <tr key={p.slug} className="border-t border-border hover:bg-canvas">
                  <td className="px-5 py-3"><Link to="/products/$slug" params={{ slug: p.slug }} className="flex items-center gap-3 font-semibold text-navy hover:text-primary"><img src={p.image} alt="" loading="lazy" className="size-10 rounded-lg bg-canvas object-cover" />{p.name}</Link></td>
                  <td className="px-5 py-3 font-semibold tabular-nums">{money(p.price)}</td>
                  <td className="px-5 py-3">{p.weight} lb</td><td className="px-5 py-3">{p.settings}</td>
                  <td className={cn("px-5 py-3", p.batteryHours >= 8 && "font-bold text-success")}>{p.battery}</td><td className="px-5 py-3">{p.warranty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-6 text-center"><Link to="/compare" className="inline-flex h-12 items-center rounded-xl border-2 border-primary/25 px-6 text-[19px] font-semibold text-primary hover:border-primary">View Full Comparison</Link></div>
      </section>

      <section className="bg-canvas py-20">
        <div className="container-x">
          <div className="reveal-block animate-fade-up reveal-delay-2">
            <SectionHeading title="Why Shop With O2 Go?" />
          </div>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-border">
            {[
              { i: Headphones, t: "Product Guidance", d: "Specialists help you choose the right device for your lifestyle and budget." },
              { i: BatteryCharging, t: "Accessory Compatibility", d: "We make sure every battery and charger fits your device." },
              { i: FileUp, t: "Prescription Support", d: "We guide you through prescription requirements step by step." },
              { i: ShieldCheck, t: "Secure Ordering", d: "Protected payments and private handling of your health data." },
            ].map((w) => (
              <div key={w.t} className="flex flex-col items-center px-6 text-center">
                <IconBubble tone="sky"><w.i className="size-7" strokeWidth={1.6} /></IconBubble>
                <p className="mt-4 font-bold text-navy">{w.t}</p><p className="mt-2 text-sm text-muted-foreground">{w.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Reviews />

      <CallBanner />

      <section className="container-x pb-20">
        <div className="reveal-block animate-fade-up reveal-delay-3">
          <SectionHeading align="left" title="Guides from Our Specialists" action={<Link to="/blog" className="inline-flex items-center gap-1 font-semibold text-primary">All articles <ArrowRight className="size-4" /></Link>} />
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {posts.map((p) => (
            <Link key={p.slug} to="/blog/$slug" params={{ slug: p.slug }} className="card-soft lift overflow-hidden">
              <img src={p.image} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />
              <div className="p-5"><p className="text-xs font-bold uppercase tracking-wider text-primary">{p.category}</p><h3 className="mt-2 text-lg font-bold text-navy">{p.title}</h3><p className="mt-2 text-sm text-muted-foreground">{p.read}</p></div>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

function Finder() {
  const [use, setUse] = useState("Travel");
  const [prio, setPrio] = useState("Lightest");
  const pool = products.filter((p) => (use === "Home" ? true : p.type === "Portable"));
  const sorted = [...pool].sort((a, b) => (prio === "Lightest" ? a.weight - b.weight : prio === "Longest battery" ? b.batteryHours - a.batteryHours : a.price - b.price));
  const pick = sorted[0];
  const Opt = ({ v, cur, set }: { v: string; cur: string; set: (s: string) => void }) => (
    <button onClick={() => set(v)} aria-pressed={cur === v} className={cn("h-11 rounded-xl border px-4 text-sm font-semibold transition-colors", cur === v ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-navy hover:border-primary")}>{v}</button>
  );
  return (
    <section className="container-x pt-10 md:pt-12">
      <div className="card-soft grid gap-8 p-6 md:grid-cols-[1.2fr_1fr] md:p-10">
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-success">Smart Finder</p>
          <h2 className="mt-2 animate-fade-up text-2xl font-extrabold text-navy md:text-3xl">Find your concentrator in 10 seconds</h2>
          <p className="mt-4 font-semibold text-navy">Where will you use it most?</p>
          <div className="mt-2 flex flex-wrap gap-2">{["Travel", "Everyday outings", "Home"].map((v) => <Opt key={v} v={v} cur={use} set={setUse} />)}</div>
          <p className="mt-5 font-semibold text-navy">What matters most?</p>
          <div className="mt-2 flex flex-wrap gap-2">{["Lightest", "Longest battery", "Best price"].map((v) => <Opt key={v} v={v} cur={prio} set={setPrio} />)}</div>
        </div>
        {pick && (
          <Link to="/products/$slug" params={{ slug: pick.slug }} className="flex items-center gap-5 rounded-2xl bg-sky p-5 lift">
            <img src={pick.image} alt={pick.name} loading="lazy" className="size-32 rounded-xl bg-background object-cover mix-blend-multiply" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-primary">Our pick · {brandName(pick.brand)}</p>
              <p className="mt-1 text-xl font-extrabold text-navy">{pick.name}</p>
              <p className="mt-1 text-sm text-muted-foreground">{pick.weight} lb · {pick.battery}</p>
              <p className="mt-2 text-lg font-bold tabular-nums text-navy">{money(pick.price)}</p>
            </div>
          </Link>
        )}
      </div>
    </section>
  );
}
