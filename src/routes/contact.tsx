import { createFileRoute } from "@tanstack/react-router";
import {
  ClipboardCheck,
  Clock,
  FileText,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { store, useCatalogVersion } from "@/lib/catalog";
import { Crumbs } from "@/components/site/Blocks";
import { ContactForm } from "@/components/site/ContactForm";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact Us | O2 Go" },
      {
        name: "description",
        content:
          "Call, email or message our oxygen specialists for help with prescriptions, orders and product questions.",
      },
      { property: "og:title", content: "Contact O2 Go" },
      {
        property: "og:description",
        content:
          "Talk to a real oxygen specialist about prescriptions, orders and product questions.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Contact,
});

const steps = [
  {
    icon: ClipboardCheck,
    title: "We review your message",
    body: "Every request is read by an oxygen specialist — not a bot or a call queue.",
  },
  {
    icon: Phone,
    title: "A specialist calls or emails",
    body: "Expect a reply within one business day, often much sooner during weekday hours.",
  },
  {
    icon: FileText,
    title: "You get a written recommendation",
    body: "Clear next steps on devices, prescriptions, orders or billing — no pressure.",
  },
];

function Contact() {
  useCatalogVersion();
  return (
    <div className="container-x py-10">
      <Crumbs items={[{ label: "Contact Us" }]} />
      <div className="mt-4 max-w-2xl animate-fade-up">
        <h1 className="text-4xl font-extrabold text-navy md:text-5xl">
          Talk to an Oxygen Specialist
        </h1>
        <span className="mt-3 block h-1 w-12 rounded-full bg-success" />
        <p className="mt-4 text-lg text-muted-foreground">
          Questions about a prescription, an order or choosing the right concentrator? Send a
          message or call — a real person answers, and we reply within one business day.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
          <ContactForm />

          <section aria-labelledby="next-steps" className="card-soft p-6 md:p-8">
            <h2 id="next-steps" className="text-xl font-bold text-navy">
              What happens next
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Three simple steps, from your message to a clear answer.
            </p>
            <ol className="mt-5 grid gap-4 sm:grid-cols-3">
              {steps.map((step, index) => (
                <li key={step.title} className="rounded-2xl border border-border bg-canvas p-4">
                  <div className="flex items-center gap-2">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                      {index + 1}
                    </span>
                    <step.icon className="size-5 text-primary" aria-hidden="true" />
                  </div>
                  <p className="mt-3 font-bold text-navy">{step.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="min-w-0 space-y-4">
          <div className="rounded-2xl bg-navy p-5 text-navy-foreground">
            <p className="text-xs font-bold uppercase tracking-wider text-success">
              Prefer to talk?
            </p>
            <h2 className="mt-2 text-xl font-bold">Call a specialist now</h2>
            <p className="mt-1 text-sm text-navy-foreground/75">
              No phone trees — a real person answers during business hours.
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

          <div className="card-soft flex items-start gap-4 p-5">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sky text-primary">
              <MapPin className="size-5" />
            </span>
            <span>
              <span className="block text-sm text-muted-foreground">Address</span>
              <span className="font-semibold text-navy">{store.address}</span>
            </span>
          </div>

          <div className="rounded-2xl bg-navy p-5 text-navy-foreground">
            <MessageSquare className="size-6 text-success" />
            <p className="mt-2 font-bold">Prescription questions?</p>
            <p className="mt-1 text-sm text-navy-foreground/75">
              Send a photo with your message and we will check it.
            </p>
            <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-navy-foreground/60">
              <ShieldCheck className="size-4" /> Your health data stays private.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
