import { Link } from "@tanstack/react-router";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { brands, store, useCatalogVersion } from "@/lib/catalog";
import { Logo } from "./Logo";

export function Footer() {
  useCatalogVersion();
  return (
    <footer className="mt-8 bg-navy text-navy-foreground">
      <div className="container-x grid gap-10 py-16 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.4fr]">
        <div>
          <Logo inverted />
          <p className="mt-5 max-w-xs text-sm leading-relaxed text-navy-foreground/70">
            Premium portable oxygen concentrators with expert guidance, secure ordering and caring
            support.
          </p>
        </div>
        <div>
          <h3 className="mb-4 font-bold">Shop</h3>
          <ul className="space-y-2.5 text-sm text-navy-foreground/70">
            <li>
              <Link to="/shop" className="hover:text-navy-foreground">
                All Concentrators
              </Link>
            </li>
            <li>
              <Link to="/compare" className="hover:text-navy-foreground">
                Compare
              </Link>
            </li>
            <li>
              <Link to="/survey" className="hover:text-navy-foreground">
                Oxygen Quiz
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h3 className="mb-4 font-bold">Brands</h3>
          <ul className="space-y-2.5 text-sm text-navy-foreground/70">
            {brands.map((b) => (
              <li key={b.slug}>
                <Link
                  to="/brands/$slug"
                  params={{ slug: b.slug }}
                  className="hover:text-navy-foreground"
                >
                  {b.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-4 font-bold">Resources</h3>
          <ul className="space-y-2.5 text-sm text-navy-foreground/70">
            <li>
              <Link to="/blog" className="hover:text-navy-foreground">
                Blog & Guides
              </Link>
            </li>
            <li>
              <Link to="/order-status" className="hover:text-navy-foreground">
                Track Order
              </Link>
            </li>
            <li>
              <Link to="/need-help" className="hover:text-navy-foreground">
                Need Help?
              </Link>
            </li>
            <li>
              <Link to="/contact" className="hover:text-navy-foreground">
                Contact Us
              </Link>
            </li>
            <li>
              <Link to="/account" className="hover:text-navy-foreground">
                My Account
              </Link>
            </li>
            <li>Prescription Info</li>
            <li>Shipping</li>
            <li>Returns & Refunds</li>
          </ul>
        </div>
        <div>
          <h3 className="mb-4 font-bold">Contact Us</h3>
          <ul className="space-y-3 text-sm text-navy-foreground/80">
            <li className="flex gap-3">
              <Phone className="size-4 shrink-0 text-success" />
              <a href={store.phoneHref}>{store.phone}</a>
            </li>
            <li className="flex gap-3">
              <Mail className="size-4 shrink-0 text-success" />
              <a href={`mailto:${store.email}`}>{store.email}</a>
            </li>
            <li className="flex gap-3">
              <Clock className="size-4 shrink-0 text-success" />
              <span>{store.hours.join(" · ")}</span>
            </li>
            <li className="flex gap-3">
              <MapPin className="size-4 shrink-0 text-success" />
              {store.address}
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-navy-foreground/10">
        <div className="container-x flex flex-col items-center justify-between gap-4 py-6 text-xs text-navy-foreground/60 md:flex-row">
          <p>© 2026 O2 Go. All rights reserved.</p>
          <div className="flex gap-5">
            <Link to="/contact" className="hover:text-navy-foreground">
              Contact
            </Link>
            <span>Privacy Policy</span>
            <span>Terms of Service</span>
            <span>HIPAA Notice</span>
          </div>
          <div className="flex gap-2">
            {["VISA", "Mastercard", "AMEX", "Discover", "PayPal"].map((c) => (
              <span
                key={c}
                className="rounded bg-navy-foreground px-2 py-1 text-[10px] font-bold text-navy"
              >
                {c}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
