import { Link } from "@tanstack/react-router";
import { Phone, Scale, Tag, Truck, PackageCheck, Lock, Plus } from "lucide-react";
import { useState } from "react";
const support = { url: "/images/support-specialist.jpg" };
import { faqs, store, useCatalogVersion } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export function TrustStrip({ className }: { className?: string }) {
  const items = [
    { icon: Tag, t: "Transparent Pricing", d: "No hidden fees, ever." },
    { icon: Truck, t: "Fast & Free Shipping", d: "On all orders in the USA." },
    { icon: PackageCheck, t: "30-Day Returns", d: "Easy returns on eligible items." },
    { icon: Lock, t: "Secure Ordering", d: "Encrypted, private checkout." },
  ];
  return (
    <div className={cn("card-soft grid grid-cols-2 gap-x-3 gap-y-4 p-4 sm:gap-x-0 sm:gap-y-5 sm:p-6 lg:grid-cols-4 lg:divide-x lg:divide-border", className)}>
      {items.map(({ icon: I, t, d }) => (
        <div key={t} className="flex items-start gap-3 px-1 sm:px-3 lg:px-6">
          <I className="mt-0.5 size-7 shrink-0 text-primary" strokeWidth={1.6} />
          <div><p className="font-bold text-navy">{t}</p><p className="text-sm text-muted-foreground">{d}</p></div>
        </div>
      ))}
    </div>
  );
}

export function CallBanner() {
  useCatalogVersion();
  return (
    <section className="container-x py-16">
      <div className="relative grid overflow-hidden rounded-3xl bg-navy text-navy-foreground md:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-6 p-8 sm:flex-row sm:items-center md:p-12">
          <span className="grid size-20 shrink-0 place-items-center rounded-full bg-background text-primary"><Phone className="size-9" /></span>
          <div>
            <h2 className="text-2xl font-bold md:text-3xl">Not sure which concentrator is right?</h2>
            <p className="mt-2 text-lg text-navy-foreground/80">Talk to an oxygen specialist at <a href={store.phoneHref} className="font-bold text-success">{store.phone}</a></p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href={store.phoneHref} className="inline-flex h-12 items-center gap-2 rounded-xl bg-success px-6 font-semibold text-success-foreground hover:bg-success/90"><Phone className="size-4" /> Speak with an Expert</a>
              <Link to="/compare" className="inline-flex h-12 items-center gap-2 rounded-xl border border-navy-foreground/30 px-6 font-semibold hover:bg-navy-foreground/10"><Scale className="size-4" /> Compare Models</Link>
            </div>
          </div>
        </div>
        <div className="relative hidden md:block">
          <img src={support.url} alt="O2 Go specialist" loading="lazy" className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-0 bg-linear-to-r from-navy to-transparent" />
        </div>
      </div>
    </section>
  );
}

export function FaqGrid() {
  useCatalogVersion();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {faqs.map((f, i) => (
        <div key={f.q} className="card-soft">
          <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} className="flex w-full items-center justify-between gap-4 p-5 text-left font-semibold text-navy">
            {f.q}
            <Plus className={cn("size-5 shrink-0 text-primary transition-transform", open === i && "rotate-45")} />
          </button>
          {open === i && <p className="px-5 pb-5 text-muted-foreground">{f.a}</p>}
        </div>
      ))}
    </div>
  );
}

export function FaqSection() {
  return (
    <section className="container-x py-16">
      <div className="mb-8 text-center">
        <h2 className="text-3xl font-extrabold text-navy md:text-[2.15rem]">Frequently Asked Questions</h2>
        <span className="mx-auto mt-3 block h-1 w-12 rounded-full bg-success" />
        <p className="mt-3 text-muted-foreground">Quick answers about prescriptions, shipping and returns.</p>
      </div>
      <FaqGrid />
    </section>
  );
}

export function Crumbs({ items }: { items: { label: string; to?: "/brands" | "/blog" | "/shop" }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
      <Link to="/" className="hover:text-primary">Home</Link>
      {items.map((c) => (
        <span key={c.label}> <span className="mx-1.5">›</span>{c.to ? <Link to={c.to} className="hover:text-primary">{c.label}</Link> : <span className="font-medium text-primary">{c.label}</span>}</span>
      ))}
    </nav>
  );
}
