import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Clock,
  Headphones,
  Mail,
  MessageSquare,
  Phone,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { store, useCatalogVersion } from "@/lib/catalog";
import { Crumbs } from "@/components/site/Blocks";
import { NeedHelpForm } from "@/components/site/NeedHelpForm";

export const Route = createFileRoute("/need-help")({
  head: () => ({
    meta: [
      { title: "Need Help? | O2 Go Support" },
      {
        name: "description",
        content:
          "Get help with your oxygen concentrator order, prescription, delivery or device questions. A real oxygen specialist replies within one business day.",
      },
      { property: "og:title", content: "Need Help? | O2 Go Support" },
      {
        property: "og:description",
        content:
          "Order, prescription, delivery or device help from real oxygen specialists — replies within one business day.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: NeedHelp,
});

const promise = [
  {
    icon: Headphones,
    title: "Talk to a real specialist",
    body: "Every request is read by a person who knows oxygen concentrators — not a bot or a call queue.",
  },
  {
    icon: Clock,
    title: "Reply within 1 business day",
    body: "Choose phone or email and we will reach you the way you prefer, usually much sooner.",
  },
  {
    icon: ShieldCheck,
    title: "Your details stay private",
    body: "We only use your information to answer this request. No marketing, no sharing.",
  },
];

function NeedHelp() {
  useCatalogVersion();
  return (
    <div className="container-x py-10">
      <Crumbs items={[{ label: "Need Help?" }]} />

      <div className="mt-4 max-w-2xl animate-fade-up">
        <span className="inline-flex items-center gap-2 rounded-full bg-sky px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary">
          <Sparkles className="size-3.5" /> Support centre
        </span>
        <h1 className="mt-4 text-4xl font-extrabold text-navy md:text-5xl">
          Need Help? We're Here for You
        </h1>
        <span className="mt-3 block h-1 w-12 rounded-full bg-success" />
        <p className="mt-4 text-lg text-muted-foreground">
          Order questions, prescription paperwork, delivery updates or picking the right
          concentrator — tell us what's going on and a specialist will get back to you within one
          business day.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          <NeedHelpForm />

          <section aria-labelledby="help-promise" className="card-soft p-6 md:p-8">
            <h2 id="help-promise" className="text-xl font-bold text-navy">
              What to expect
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Straightforward support from people who understand oxygen therapy.
            </p>
            <ul className="mt-5 grid gap-4 sm:grid-cols-3">
              {promise.map((item) => (
                <li key={item.title} className="rounded-2xl border border-border bg-canvas p-4">
                  <item.icon className="size-6 text-primary" aria-hidden="true" />
                  <p className="mt-3 font-bold text-navy">{item.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {item.body}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="min-w-0 space-y-4">
          <div className="rounded-2xl bg-navy p-5 text-navy-foreground">
            <p className="text-xs font-bold uppercase tracking-wider text-success">
              Need an answer now?
            </p>
            <h2 className="mt-2 text-xl font-bold">Call a specialist</h2>
            <p className="mt-1 text-sm text-navy-foreground/75">
              A real person answers during business hours.
            </p>
            <a
              href={store.phoneHref}
              className="mt-4 flex h-12 items-center justify-center gap-2 rounded-xl bg-success font-bold text-success-foreground hover:bg-success/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-success/50 focus-visible:ring-offset-2 focus-visible:ring-offset-navy"
            >
              <Phone className="size-4" /> {store.phone}
            </a>
            <p className="mt-3 text-xs text-navy-foreground/60">
              If this is a medical emergency, call 911. We cannot provide emergency care.
            </p>
          </div>

          <a
            href={`mailto:${store.email}`}
            className="card-soft flex min-w-0 items-start gap-4 p-5 transition-colors hover:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sky text-primary">
              <Mail className="size-5" />
            </span>
            <span className="min-w-0 break-words">
              <span className="block text-sm text-muted-foreground">Email us</span>
              <span className="font-bold text-navy">{store.email}</span>
            </span>
          </a>

          <div className="card-soft flex items-start gap-4 p-5">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sky text-primary">
              <Clock className="size-5" />
            </span>
            <span>
              <span className="block text-sm text-muted-foreground">Hours</span>
              {store.hours.map((hours) => (
                <span key={hours} className="block font-semibold text-navy">
                  {hours}
                </span>
              ))}
            </span>
          </div>

          <div className="card-soft p-5">
            <MessageSquare className="size-6 text-primary" />
            <p className="mt-2 font-bold text-navy">Looking for quick answers?</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Browse common questions or check your order status.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                to="/contact"
                className="inline-flex h-10 items-center rounded-xl border border-border px-4 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
              >
                Contact page
              </Link>
              <Link
                to="/account"
                className="inline-flex h-10 items-center rounded-xl border border-border px-4 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
              >
                My orders
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
