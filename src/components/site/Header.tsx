import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ChevronDown,
  FileText,
  Headphones,
  Mail,
  Menu,
  Newspaper,
  Phone,
  ShoppingCart,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { brands, store, useCatalogVersion } from "@/lib/catalog";
import { Logo } from "./Logo";
import { useCart } from "./cart";

const nav = [
  { label: "Shop Concentrators", to: "/shop" as const },
  { label: "Compare", to: "/compare" as const },
  { label: "Oxygen Quiz", to: "/survey" as const },
  { label: "Brands", to: "/brands" as const, mega: true },
  { label: "Blog", to: "/blog" as const },
];

export function Header() {
  useCatalogVersion();
  const { count, openCart } = useCart();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/90 backdrop-blur-md">
      <div className="hidden border-b border-border bg-canvas md:block">
        <div className="container-x flex h-9 items-center justify-between text-xs text-muted-foreground">
          <p>Free shipping on every order · Prescription support from real specialists</p>
          <div className="flex gap-5">
            <span className="inline-flex items-center gap-1.5">
              <FileText className="size-3.5" />
              Prescription Required
            </span>
            <Link
              to="/blog"
              className="inline-flex items-center gap-1.5 font-semibold text-navy hover:text-primary"
            >
              <Newspaper className="size-3.5" />
              Blog
            </Link>
            <Link to="/survey" className="inline-flex items-center gap-1.5 hover:text-primary">
              <Sparkles className="size-3.5" />
              Oxygen Quiz
            </Link>
            <Link
              to="/account"
              className="inline-flex items-center gap-1.5 font-semibold text-navy hover:text-primary"
            >
              <UserRound className="size-3.5" />
              My Account
            </Link>
            <Link
              to="/contact"
              className="inline-flex items-center gap-1.5 font-semibold text-navy hover:text-primary"
            >
              <Mail className="size-3.5" />
              Contact Us
            </Link>
          </div>
        </div>
      </div>
      <div className="container-x flex h-[72px] items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            className="lg:hidden"
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen(true)}
          >
            <Menu className="size-6 shrink-0 text-navy" />
          </button>
          <Logo />
        </div>
        <nav className="hidden items-center gap-1 lg:flex">
          {nav.map((n) => (
            <div key={n.label} className="group relative">
              <Link
                to={n.to}
                className="inline-flex h-[72px] items-center gap-1 border-b-2 border-transparent px-3 text-[15px] font-semibold text-navy hover:text-primary"
                activeProps={{ className: "border-primary! text-primary" }}
              >
                {n.label}
                {n.mega && <ChevronDown className="size-4" />}
              </Link>
              {n.mega && (
                <div className="invisible absolute left-1/2 top-full w-[520px] -translate-x-1/2 opacity-0 transition-opacity group-hover:visible group-hover:opacity-100">
                  <div className="card-soft grid grid-cols-2 gap-1 p-3">
                    {brands.map((b) => (
                      <Link
                        key={b.slug}
                        to="/brands/$slug"
                        params={{ slug: b.slug }}
                        className="rounded-lg p-3 hover:bg-sky"
                      >
                        <p className="font-bold text-navy">{b.name}</p>
                        <p className="line-clamp-1 text-sm text-muted-foreground">{b.line}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <a
            href={store.phoneHref}
            className="hidden h-11 items-center gap-2 rounded-xl bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/90 md:inline-flex"
          >
            <Phone className="size-4" /> {store.phone}
          </a>
          <a
            href={store.phoneHref}
            aria-label="Call us"
            className="grid size-10 place-items-center rounded-full text-primary md:hidden"
          >
            <Phone className="size-5" />
          </a>
          <Link
            to="/need-help"
            aria-label="Need help"
            title="Need help?"
            className="hidden size-10 place-items-center rounded-full text-navy hover:bg-sky sm:grid"
          >
            <Mail className="size-5" />
          </Link>
          <Link
            to="/account"
            aria-label="My account"
            title="My account"
            className="grid size-10 place-items-center rounded-full text-navy hover:bg-sky"
          >
            <UserRound className="size-5" />
          </Link>
          <button
            onClick={openCart}
            aria-label={`Cart, ${count} items`}
            className="relative grid size-10 place-items-center rounded-full text-navy hover:bg-sky"
          >
            <ShoppingCart className="size-5" />
            <span className="absolute right-0.5 top-0.5 grid size-5 place-items-center rounded-full bg-success text-[11px] font-bold text-success-foreground">
              {count}
            </span>
          </button>
        </div>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 bg-navy/40 lg:hidden" onClick={() => setOpen(false)}>
          <div
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            className="h-full w-80 max-w-[85vw] overflow-y-auto bg-background p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-center justify-between">
              <Logo />
              <button
                aria-label="Close menu"
                onClick={() => setOpen(false)}
                className="grid size-9 place-items-center rounded-full text-navy hover:bg-sky focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              >
                <X className="size-6" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Link
                to="/survey"
                onClick={() => setOpen(false)}
                className="flex flex-col items-center gap-1.5 rounded-xl bg-sky p-3 text-center text-xs font-bold text-primary hover:bg-sky/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <Sparkles className="size-5" aria-hidden="true" />
                Oxygen Quiz
              </Link>
              <Link
                to="/blog"
                onClick={() => setOpen(false)}
                className="flex flex-col items-center gap-1.5 rounded-xl bg-sky p-3 text-center text-xs font-bold text-primary hover:bg-sky/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <FileText className="size-5" aria-hidden="true" />
                Blog
              </Link>
              <Link
                to="/contact"
                onClick={() => setOpen(false)}
                className="flex flex-col items-center gap-1.5 rounded-xl bg-sky p-3 text-center text-xs font-bold text-primary hover:bg-sky/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <Mail className="size-5" aria-hidden="true" />
                Contact Us
              </Link>
              <Link
                to="/need-help"
                onClick={() => setOpen(false)}
                className="flex flex-col items-center gap-1.5 rounded-xl bg-sky p-3 text-center text-xs font-bold text-primary hover:bg-sky/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <Headphones className="size-5" aria-hidden="true" />
                Need Help?
              </Link>
              <Link
                to="/account"
                onClick={() => setOpen(false)}
                className="flex flex-col items-center gap-1.5 rounded-xl bg-sky p-3 text-center text-xs font-bold text-primary hover:bg-sky/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <UserRound className="size-5" aria-hidden="true" />
                My Account
              </Link>
            </div>

            <nav aria-label="Mobile" className="mt-6 flex flex-col">
              {nav
                .filter((item) => item.to !== "/blog" && item.to !== "/survey")
                .map((item) => (
                  <Link
                    key={item.label}
                    to={item.to}
                    onClick={() => setOpen(false)}
                    className="border-b border-border py-3.5 text-lg font-semibold text-navy hover:text-primary focus:outline-none focus-visible:text-primary"
                  >
                    {item.label}
                  </Link>
                ))}
            </nav>

            <p className="mb-1 mt-5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Brands
            </p>
            <div className="flex flex-col">
              {brands.map((b) => (
                <Link
                  key={b.slug}
                  to="/brands/$slug"
                  params={{ slug: b.slug }}
                  onClick={() => setOpen(false)}
                  className="py-2.5 pl-1 text-muted-foreground hover:text-primary"
                >
                  {b.name}
                </Link>
              ))}
            </div>

            <a
              href={store.phoneHref}
              className="mt-6 flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground"
            >
              <Phone className="size-4" /> Call an expert
            </a>
            <a
              href={`mailto:${store.email}`}
              className="mt-3 flex h-11 items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-navy hover:border-primary hover:text-primary"
            >
              <Mail className="size-4" /> Email support
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
