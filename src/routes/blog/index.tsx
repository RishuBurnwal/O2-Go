import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Calendar, Clock, Mail, Sparkles } from "lucide-react";
import { posts, store, useCatalogVersion } from "@/lib/catalog";
import { Crumbs } from "@/components/site/Blocks";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/blog/")({
  head: () => ({
    meta: [
      { title: "Oxygen Therapy Guides & Blog | O2 Go" },
      {
        name: "description",
        content: "Guides on portable oxygen concentrators, travel, batteries and daily living.",
      },
      { property: "og:title", content: "Oxygen Therapy Guides" },
      {
        property: "og:description",
        content: "Guides on portable oxygen concentrators, travel and batteries.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Blog,
});

const categories = ["All", "Oxygen Concentrators", "Travel & Lifestyle", "Using Your POC"] as const;
type Category = (typeof categories)[number];

function Blog() {
  useCatalogVersion();
  const [active, setActive] = useState<Category>("All");
  const [email, setEmail] = useState("");
  const [newsletterError, setNewsletterError] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  const filtered = active === "All" ? posts : posts.filter((post) => post.category === active);
  const featured = filtered[0];
  const rest = filtered.slice(1);

  const subscribe = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setNewsletterError("Please enter a valid email address.");
      setSubscribed(false);
      return;
    }
    setNewsletterError("");
    setSubscribed(true);
    setEmail("");
  };

  return (
    <div className="container-x py-10">
      <Crumbs items={[{ label: "Blog" }]} />

      <div className="mt-4 max-w-3xl animate-fade-up">
        <p className="text-xs font-bold uppercase tracking-wider text-primary">
          Guides & Resources
        </p>
        <h1 className="mt-2 text-4xl font-extrabold text-navy md:text-5xl">
          Oxygen Therapy Guides
        </h1>
        <span className="mt-3 block h-1 w-12 rounded-full bg-success" />
        <p className="mt-4 text-lg text-muted-foreground">
          Clear, practical advice from our oxygen specialists — choosing a concentrator, traveling
          with oxygen, and getting the most from your POC every day.
        </p>
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Filter articles by category" className="flex flex-wrap gap-2">
          {categories.map((category) => {
            const isActive = active === category;
            const count =
              category === "All"
                ? posts.length
                : posts.filter((post) => post.category === category).length;
            return (
              <button
                key={category}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActive(category)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-navy hover:border-primary hover:text-primary",
                )}
              >
                {category}
                <span
                  className={cn(
                    "text-xs font-bold",
                    isActive ? "text-primary-foreground/70" : "text-muted-foreground",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          Showing {filtered.length} {filtered.length === 1 ? "guide" : "guides"}
        </p>
      </div>

      {featured ? (
        <Link
          to="/blog/$slug"
          params={{ slug: featured.slug }}
          className="card-soft lift group mt-8 grid overflow-hidden md:grid-cols-2"
        >
          <div className="relative">
            <img
              src={featured.image}
              alt={`Illustration for ${featured.title}`}
              fetchPriority="high"
              className="aspect-[16/10] h-full w-full object-cover md:aspect-auto"
            />
            <span className="absolute left-4 top-4 rounded-full bg-background/95 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary shadow-sm">
              Featured guide
            </span>
          </div>
          <div className="flex flex-col justify-center p-6 md:p-8">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              {featured.category}
            </p>
            <h2 className="mt-2 text-2xl font-extrabold leading-tight text-navy group-hover:text-primary md:text-3xl">
              {featured.title}
            </h2>
            <p className="mt-3 text-muted-foreground">{featured.excerpt}</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="size-4" aria-hidden="true" />
                {featured.date}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-4" aria-hidden="true" />
                {featured.read}
              </span>
            </div>
            <span className="mt-6 inline-flex w-fit items-center gap-1.5 font-bold text-primary group-hover:gap-2.5">
              Read the guide <ArrowRight className="size-4" aria-hidden="true" />
            </span>
          </div>
        </Link>
      ) : (
        <div className="card-soft mt-8 p-10 text-center">
          <p className="text-lg font-semibold text-navy">No guides in this category yet.</p>
          <button
            type="button"
            onClick={() => setActive("All")}
            className="mt-3 font-semibold text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            Show all guides
          </button>
        </div>
      )}

      {rest.length > 0 && (
        <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {rest.map((post) => (
            <Link
              key={post.slug}
              to="/blog/$slug"
              params={{ slug: post.slug }}
              className="card-soft lift group flex flex-col overflow-hidden"
            >
              <div className="overflow-hidden">
                <img
                  src={post.image}
                  alt={`Illustration for ${post.title}`}
                  loading="lazy"
                  className="aspect-[16/9] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <div className="flex flex-1 flex-col p-6">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  {post.category}
                </p>
                <h2 className="mt-2 text-xl font-bold leading-snug text-navy group-hover:text-primary">
                  {post.title}
                </h2>
                <p className="mt-2 flex-1 text-muted-foreground">{post.excerpt}</p>
                <div className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="size-4" aria-hidden="true" />
                    {post.read}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                    Read{" "}
                    <ArrowRight
                      className="size-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <section
        aria-labelledby="blog-newsletter"
        className="mt-14 overflow-hidden rounded-3xl bg-navy text-navy-foreground"
      >
        <div className="grid gap-8 p-7 md:grid-cols-[1.15fr_1fr] md:p-12">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-success/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-success">
              <Mail className="size-3.5" aria-hidden="true" /> Newsletter
            </span>
            <h2 id="blog-newsletter" className="mt-4 text-2xl font-extrabold md:text-3xl">
              One useful guide, once a month
            </h2>
            <p className="mt-2 max-w-md text-navy-foreground/75">
              Practical oxygen therapy tips, travel checklists and new-device notes. No spam,
              unsubscribe anytime.
            </p>
            <form onSubmit={subscribe} noValidate className="mt-5">
              <label htmlFor="blog-email" className="sr-only">
                Email address
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="blog-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setSubscribed(false);
                    if (newsletterError) setNewsletterError("");
                  }}
                  placeholder="you@example.com"
                  aria-invalid={Boolean(newsletterError)}
                  aria-describedby={newsletterError ? "blog-email-error" : "blog-email-status"}
                  className={cn(
                    "h-12 min-w-0 flex-1 rounded-xl border bg-background px-3.5 text-navy outline-none placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/20",
                    newsletterError ? "border-highlight" : "border-transparent",
                  )}
                />
                <button
                  type="submit"
                  className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-success px-5 font-bold text-success-foreground hover:bg-success/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-success/50 focus-visible:ring-offset-2 focus-visible:ring-offset-navy"
                >
                  <Mail className="size-4" aria-hidden="true" /> Subscribe
                </button>
              </div>
              {newsletterError ? (
                <p
                  id="blog-email-error"
                  role="alert"
                  className="mt-2 text-sm font-medium text-highlight"
                >
                  {newsletterError}
                </p>
              ) : (
                <p
                  id="blog-email-status"
                  aria-live="polite"
                  className="mt-2 text-sm text-navy-foreground/60"
                >
                  {subscribed
                    ? "You're on the list. Look for the next guide soon."
                    : "We never share your email address."}
                </p>
              )}
            </form>
          </div>

          <div className="rounded-2xl border border-navy-foreground/15 bg-navy-foreground/5 p-6">
            <span className="grid size-11 place-items-center rounded-full bg-background text-primary">
              <Sparkles className="size-5" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-xl font-bold">Not sure which concentrator fits?</h3>
            <p className="mt-2 text-sm text-navy-foreground/75">
              Answer a few questions about flow settings and lifestyle, and we will shortlist the
              right devices.
            </p>
            <Link
              to="/survey"
              className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              Take the Oxygen Quiz <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <a
              href={store.phoneHref}
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-navy-foreground/25 font-semibold hover:bg-navy-foreground/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-foreground/40"
            >
              Call {store.phone}
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
