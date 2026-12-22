import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { brands, hydrateCatalog, products, useCatalogVersion } from "@/lib/catalog";
import { ProductCard } from "@/components/site/ProductCard";
import { SectionHeading } from "@/components/site/Section";
import { CallBanner, Crumbs } from "@/components/site/Blocks";

export const Route = createFileRoute("/brands/$slug")({
  loader: async ({ params }) => {
    await hydrateCatalog();
    const brand = brands.find((b) => b.slug === params.slug);
    if (!brand) throw notFound();
    return { brand };
  },
  head: ({ loaderData }) => {
    const n = loaderData?.brand.name ?? "Brand";
    const d = `Shop genuine ${n} oxygen concentrators with free shipping and expert support.`;
    return { meta: [{ title: `${n} Oxygen Concentrators | O2 Go` }, { name: "description", content: d }, { property: "og:title", content: `${n} Oxygen Concentrators` }, { property: "og:description", content: d }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] };
  },
  notFoundComponent: () => <div className="container-x py-24 text-center"><h1 className="text-3xl font-bold text-navy">Brand not found</h1><Link to="/brands" className="mt-4 inline-block font-semibold text-primary">See all brands</Link></div>,
  errorComponent: () => <div className="container-x py-24 text-center text-navy">Something went wrong loading this brand.</div>,
  component: BrandPage,
});

function BrandPage() {
  useCatalogVersion();
  const { brand: loaded } = Route.useLoaderData();
  // Re-resolve from the live catalog so DB hydration updates the copy.
  const brand = brands.find((b) => b.slug === loaded.slug) ?? loaded;
  const items = products.filter((p) => p.brand === brand.slug);
  return (
    <>
      <section className="bg-linear-to-b from-sky to-background">
        <div className="container-x py-14">
          <Crumbs items={[{ label: "Brands", to: "/brands" }, { label: brand.name }]} />
          <div className="mt-6 grid gap-10 md:grid-cols-[1.4fr_1fr] md:items-end">
            <div>
              <h1 className="text-4xl font-extrabold text-navy md:text-6xl">{brand.name}</h1>
              <p className="mt-3 text-xl font-semibold text-primary">{brand.line}</p>
              <p className="mt-4 max-w-xl text-lg text-muted-foreground">{brand.about}</p>
            </div>
            <div className="card-soft grid grid-cols-3 divide-x divide-border p-5 text-center">
              {[["Founded", brand.founded], ["Flagship", brand.flagship], ["Models", String(items.length)]].map(([k, v]) => <div key={k}><p className="text-xs uppercase tracking-wider text-muted-foreground">{k}</p><p className="mt-1 font-bold text-navy">{v}</p></div>)}
            </div>
          </div>
        </div>
      </section>
      <section className="container-x py-14">
        <SectionHeading align="left" title={`Shop ${brand.name}`} />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{items.map((p) => <ProductCard key={p.slug} p={p} />)}</div>
      </section>
      <CallBanner />
    </>
  );
}
