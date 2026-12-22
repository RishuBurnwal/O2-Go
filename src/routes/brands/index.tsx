import { createFileRoute, Link } from "@tanstack/react-router";
import { Award, BadgeCheck, Headphones, Truck } from "lucide-react";
import { brands, products, useCatalogVersion } from "@/lib/catalog";
import { ProductCard } from "@/components/site/ProductCard";
import { SectionHeading } from "@/components/site/Section";
import { CallBanner, Crumbs } from "@/components/site/Blocks";

export const Route = createFileRoute("/brands/")({
  head: () => ({ meta: [{ title: "Oxygen Concentrator Brands | O2 Go" }, { name: "description", content: "Shop Inogen, OxyGo, CAIRE, Philips Respironics and ARYA oxygen concentrators." }, { property: "og:title", content: "Oxygen Concentrator Brands" }, { property: "og:description", content: "Shop Inogen, OxyGo, CAIRE, Philips Respironics and ARYA oxygen concentrators." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Brands,
});

function Brands() {
  useCatalogVersion();
  return (
    <>
      <section className="bg-linear-to-b from-sky to-background">
        <div className="container-x grid items-center gap-10 py-14 md:grid-cols-2">
          <div>
            <Crumbs items={[{ label: "Brands" }]} />
            <h1 className="mt-5 text-4xl font-extrabold leading-tight text-navy md:text-6xl">Quality Brands.<br /><span className="text-primary">Better Breathing.</span></h1>
            <span className="mt-5 block h-1 w-16 rounded-full bg-success" />
            <p className="mt-5 max-w-md text-lg text-muted-foreground">We carry the most trusted names in oxygen therapy, so you get reliable performance for an active life.</p>
            <div className="mt-8 grid max-w-md grid-cols-4 gap-3 text-center text-xs font-semibold text-navy">
              {[{ i: BadgeCheck, t: "Genuine Products" }, { i: Award, t: "Full Warranty" }, { i: Headphones, t: "Expert Support" }, { i: Truck, t: "Free Shipping" }].map((x) => <div key={x.t} className="flex flex-col items-center gap-2"><x.i className="size-7 text-primary" strokeWidth={1.6} />{x.t}</div>)}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">{products.slice(0, 4).map((p) => <img key={p.slug} src={p.image} alt={p.name} className="aspect-square rounded-2xl bg-canvas object-cover shadow-card" />)}</div>
        </div>
      </section>
      <section className="container-x py-16">
        <SectionHeading title="Shop by Trusted Brands" sub="Explore concentrators from industry-leading manufacturers." />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {brands.map((b) => {
            const items = products.filter((p) => p.brand === b.slug);
            return (
              <div key={b.slug} className="card-soft lift flex flex-col p-5 text-center">
                <p className="font-display text-2xl font-extrabold text-navy">{b.name}</p>
                <p className="mt-2 text-sm text-muted-foreground">{b.line}</p>
                <div className="my-5 flex justify-center gap-2">{items.slice(0, 2).map((p) => <img key={p.slug} src={p.image} alt="" loading="lazy" className="size-20 rounded-lg bg-canvas object-cover mix-blend-multiply" />)}</div>
                <Link to="/brands/$slug" params={{ slug: b.slug }} className="mt-auto inline-flex h-11 items-center justify-center rounded-xl border-2 border-primary/25 font-semibold text-primary hover:border-primary">Shop {b.name.split(" ")[0]}</Link>
              </div>
            );
          })}
        </div>
      </section>
      <section className="bg-canvas py-16"><div className="container-x">
        <SectionHeading title="Top-Rated Portable Concentrators" />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{products.filter((p) => p.type === "Portable").slice(0, 4).map((p) => <ProductCard key={p.slug} p={p} />)}</div>
      </div></section>
      <CallBanner />
    </>
  );
}
