import { useEffect, useState } from "react";
import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Calendar,
  Check,
  CircleCheck,
  Clock,
  Copy,
  Filter,
  Phone,
  Share2,
  Sparkles,
  User,
  Wind,
  Zap,
} from "lucide-react";
import { hydrateCatalog, posts, store, useCatalogVersion } from "@/lib/catalog";
import { Crumbs } from "@/components/site/Blocks";

export const Route = createFileRoute("/blog/$slug")({
  loader: async ({ params }) => {
    // Wait for the DB catalog so posts published from the admin panel resolve on direct URLs.
    await hydrateCatalog();
    const post = posts.find((p) => p.slug === params.slug);
    if (!post) throw notFound();
    return { post };
  },
  head: ({ loaderData }) => {
    const title = loaderData?.post.title ?? "Article";
    const description = loaderData?.post.excerpt ?? "Oxygen therapy guide";
    const image = loaderData?.post.image;
    return {
      meta: [
        { title: `${title} | O2 Go` },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:image", content: image ?? "" },
        { name: "author", content: "O2 Go Specialists" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  notFoundComponent: () => (
    <div className="container-x py-24 text-center">
      <h1 className="text-3xl font-bold text-navy">Article not found</h1>
      <p className="mt-2 text-muted-foreground">
        That guide may have moved. Browse all of our oxygen therapy articles instead.
      </p>
      <Link to="/blog" className="mt-4 inline-block font-semibold text-primary hover:underline">
        All articles
      </Link>
    </div>
  ),
  errorComponent: () => (
    <div className="container-x py-24 text-center text-navy">
      Something went wrong loading this article.
    </div>
  ),
  component: Article,
});

const takeawaysByCategory: Record<string, string[]> = {
  "Oxygen Concentrators": [
    "A POC pulls in room air, removes nitrogen and delivers concentrated oxygen as you breathe.",
    "Portable concentrators are typically pulse-dose devices — confirm continuous-flow needs with your clinician.",
    "Battery runtime drops as the flow setting rises, so plan a spare battery for longer outings.",
    "A valid prescription is required before a concentrator ships in the USA.",
  ],
  "Travel & Lifestyle": [
    "Check that your POC is FAA-compliant before booking — most major portable models are.",
    "Carry enough batteries for the flight plus delays, and keep them in your carry-on bag.",
    "Ask your airline about medical clearance and any pre-flight paperwork in advance.",
    "Keep your prescription and device labels where you can reach them quickly.",
  ],
  "Using Your POC": [
    "Runtime depends on flow setting, breathing rate and battery age.",
    "Charge after every use and avoid fully draining the battery to protect its long-term health.",
    "Keep intake vents and filters clean so the compressor does not have to work harder.",
    "Add a second battery if you regularly spend more than a few hours away from power.",
  ],
};

const fallbackTakeaways = [
  "Practical guidance from our oxygen therapy specialists, written in plain English.",
  "Always follow the flow setting and schedule prescribed by your clinician.",
  "Call us if your needs change — the right device should change with them.",
];

const sectionLinks = [
  { id: "how-it-works", label: "How it works" },
  { id: "who-uses-one", label: "Who uses one" },
  { id: "next-steps", label: "Choosing the right POC" },
];

function ShareButtons({ title }: { title: string }) {
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setShareUrl(window.location.href);
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyLink = async () => {
    const link = shareUrl ?? window.location.href;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      const area = document.createElement("textarea");
      area.value = link;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
      setCopied(true);
    }
  };

  const xHref = shareUrl
    ? `https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(title)}`
    : undefined;
  const facebookHref = shareUrl
    ? `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`
    : undefined;
  const shareButton =
    "inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-sm font-semibold text-navy transition-colors hover:border-primary hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy">
        <Share2 className="size-4" aria-hidden="true" /> Share
      </span>
      <button type="button" onClick={copyLink} className={shareButton} aria-live="polite">
        {copied ? (
          <Check className="size-4 text-success" aria-hidden="true" />
        ) : (
          <Copy className="size-4" aria-hidden="true" />
        )}
        {copied ? "Link copied" : "Copy link"}
      </button>
      <a
        href={xHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-disabled={!xHref}
        onClick={(event) => {
          if (!xHref) event.preventDefault();
        }}
        className={shareButton}
      >
        <Share2 className="size-4" aria-hidden="true" /> X
      </a>
      <a
        href={facebookHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-disabled={!facebookHref}
        onClick={(event) => {
          if (!facebookHref) event.preventDefault();
        }}
        className={shareButton}
      >
        <Share2 className="size-4" aria-hidden="true" /> Facebook
      </a>
    </div>
  );
}

function Article() {
  useCatalogVersion();
  const { post: loaded } = Route.useLoaderData();
  // Re-resolve from the live catalog so DB hydration updates the article copy.
  const post = posts.find((p) => p.slug === loaded.slug) ?? loaded;
  const takeaways = takeawaysByCategory[post.category] ?? fallbackTakeaways;
  const related = [
    ...posts.filter(
      (candidate) => candidate.slug !== post.slug && candidate.category === post.category,
    ),
    ...posts.filter(
      (candidate) => candidate.slug !== post.slug && candidate.category !== post.category,
    ),
  ].slice(0, 3);

  return (
    <div className="container-x py-8">
      <Crumbs items={[{ label: "Blog", to: "/blog" }, { label: post.title }]} />

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          <article className="card-soft overflow-hidden">
            <div className="mx-auto max-w-3xl px-6 pb-6 pt-8 md:px-10 md:pt-10">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                {post.category}
              </p>
              <h1 className="mt-3 text-3xl font-extrabold leading-tight text-navy md:text-[2.75rem] md:leading-[1.1]">
                {post.title}
              </h1>
              <p className="mt-3 text-lg leading-relaxed text-muted-foreground">{post.excerpt}</p>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="size-4" aria-hidden="true" />
                  <span>{post.date}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-4" aria-hidden="true" />
                  {post.read}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Filter className="size-4" aria-hidden="true" />
                  {post.category}
                </span>
              </div>

              <div className="mt-5 flex flex-col gap-4 border-y border-border py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-full bg-sky text-sm font-bold text-primary"
                  >
                    OC
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-navy">
                      O2 Go Specialists
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Our in-house oxygen therapy team
                    </p>
                  </div>
                </div>
                <ShareButtons title={post.title} />
              </div>
            </div>

            <img
              src={post.image}
              alt={`Illustration for ${post.title}`}
              fetchPriority="high"
              className="aspect-[16/8] w-full object-cover"
            />

            <div className="mx-auto max-w-3xl px-6 py-8 md:px-10 md:py-10">
              <div className="rounded-2xl border border-border bg-canvas p-5 md:p-6">
                <h2 className="text-lg font-bold text-navy">Key takeaways</h2>
                <ul className="mt-3 space-y-2.5">
                  {takeaways.map((takeaway) => (
                    <li
                      key={takeaway}
                      className="flex gap-2.5 text-[1.0625rem] leading-relaxed text-foreground"
                    >
                      <CircleCheck
                        className="mt-1 size-5 shrink-0 text-success"
                        aria-hidden="true"
                      />
                      {takeaway}
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-sm text-muted-foreground">
                  General education only — always follow the prescription and instructions from your
                  clinician.
                </p>
              </div>

              <div className="mt-8 space-y-6 text-[1.0625rem] leading-8 text-foreground">
                <p>
                  A portable oxygen concentrator (POC) is a lightweight, battery-powered medical
                  device that delivers supplemental oxygen on the go. Unlike tanks, a POC pulls in
                  room air, filters out nitrogen and delivers concentrated oxygen — helping you
                  breathe easier while keeping your independence.
                </p>

                <section id="how-it-works" className="scroll-mt-32">
                  <h2 className="pt-2 text-2xl font-bold text-navy">How does it work?</h2>
                  <div className="mt-4 grid gap-4 sm:grid-cols-3">
                    {[
                      { icon: Wind, title: "Takes in air", body: "Pulls in ambient room air." },
                      {
                        icon: Filter,
                        title: "Filters nitrogen",
                        body: "A sieve bed removes nitrogen.",
                      },
                      { icon: Zap, title: "Delivers oxygen", body: "Pulses oxygen as you inhale." },
                    ].map((step, index) => (
                      <div
                        key={step.title}
                        className="rounded-2xl border border-border bg-canvas p-5"
                      >
                        <step.icon className="size-7 text-primary" aria-hidden="true" />
                        <p className="mt-3 font-bold text-navy">
                          {index + 1}. {step.title}
                        </p>
                        <p className="text-base text-muted-foreground">{step.body}</p>
                      </div>
                    ))}
                  </div>
                </section>

                <section id="who-uses-one" className="scroll-mt-32">
                  <h2 className="pt-2 text-2xl font-bold text-navy">Who uses one?</h2>
                  <ul className="mt-3 space-y-2">
                    {[
                      "People with COPD who need supplemental oxygen",
                      "Adults with chronic respiratory conditions",
                      "Active users who want mobility and freedom",
                      "Travelers who need oxygen on flights",
                    ].map((item) => (
                      <li key={item} className="flex gap-2.5">
                        <CircleCheck
                          className="mt-1.5 size-5 shrink-0 text-success"
                          aria-hidden="true"
                        />
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>

                <div id="next-steps" className="scroll-mt-32 rounded-2xl bg-sky p-6">
                  <p className="text-xl font-bold text-navy">Need help choosing the right POC?</p>
                  <p className="mt-1 text-base text-muted-foreground">
                    Our specialists will match a device to your prescription and lifestyle.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <a
                      href={store.phoneHref}
                      className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <Phone className="size-4" aria-hidden="true" />
                      {store.phone}
                    </a>
                    <Link
                      to="/survey"
                      className="inline-flex h-11 items-center gap-2 rounded-xl border border-primary/25 bg-background px-5 font-semibold text-primary hover:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                    >
                      <Sparkles className="size-4" aria-hidden="true" />
                      Oxygen Quiz
                    </Link>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-mint text-xs font-bold text-success"
                  >
                    OC
                  </span>
                  <p className="text-sm text-muted-foreground">
                    Written by{" "}
                    <span className="font-semibold text-navy">O2 Go Specialists</span>
                  </p>
                </div>
                <ShareButtons title={post.title} />
              </div>
            </div>
          </article>

          {related.length > 0 && (
            <section aria-labelledby="related-posts" className="mt-10">
              <h2 id="related-posts" className="text-2xl font-extrabold text-navy">
                Keep reading
              </h2>
              <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {related.map((item) => (
                  <Link
                    key={item.slug}
                    to="/blog/$slug"
                    params={{ slug: item.slug }}
                    className="card-soft lift group overflow-hidden"
                  >
                    <img
                      src={item.image}
                      alt={`Illustration for ${item.title}`}
                      loading="lazy"
                      className="aspect-[16/9] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                    <div className="p-5">
                      <p className="text-xs font-bold uppercase tracking-wider text-primary">
                        {item.category}
                      </p>
                      <h3 className="mt-2 font-bold leading-snug text-navy group-hover:text-primary">
                        {item.title}
                      </h3>
                      <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Clock className="size-4" aria-hidden="true" />
                        {item.read}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section
            aria-labelledby="article-quiz"
            className="mt-10 overflow-hidden rounded-3xl bg-navy p-6 text-navy-foreground md:p-8"
          >
            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div className="flex gap-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-background text-primary">
                  <Sparkles className="size-6" aria-hidden="true" />
                </span>
                <div>
                  <h2 id="article-quiz" className="text-xl font-bold md:text-2xl">
                    Find your match in two minutes
                  </h2>
                  <p className="mt-1 text-sm text-navy-foreground/75">
                    Tell us your flow setting and how you spend your day — we will shortlist
                    concentrators that fit.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                <Link
                  to="/survey"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-success px-5 font-semibold text-success-foreground hover:bg-success/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-success/50 focus-visible:ring-offset-2 focus-visible:ring-offset-navy"
                >
                  Take the Oxygen Quiz <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <a
                  href={store.phoneHref}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-navy-foreground/25 px-5 font-semibold hover:bg-navy-foreground/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-foreground/40"
                >
                  <Phone className="size-4" aria-hidden="true" /> Call us
                </a>
              </div>
            </div>
          </section>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-32 lg:h-fit">
          <nav aria-labelledby="in-this-guide" className="card-soft p-6">
            <h2 id="in-this-guide" className="text-lg font-bold text-navy">
              In this guide
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li>
                <a href="#how-it-works" className="text-muted-foreground hover:text-primary">
                  How it works
                </a>
              </li>
              <li>
                <a href="#who-uses-one" className="text-muted-foreground hover:text-primary">
                  Who uses one
                </a>
              </li>
              <li>
                <a href="#next-steps" className="text-muted-foreground hover:text-primary">
                  Choosing the right POC
                </a>
              </li>
            </ul>
          </nav>

          <div className="card-soft p-6">
            <h2 className="text-lg font-bold text-navy">More guides</h2>
            <div className="mt-4 space-y-4">
              {posts
                .filter((item) => item.slug !== post.slug)
                .map((item) => (
                  <Link
                    key={item.slug}
                    to="/blog/$slug"
                    params={{ slug: item.slug }}
                    className="flex gap-3 hover:text-primary"
                  >
                    <img
                      src={item.image}
                      alt={`Illustration for ${item.title}`}
                      loading="lazy"
                      className="size-20 shrink-0 rounded-lg object-cover"
                    />
                    <span>
                      <span className="block font-semibold leading-snug text-navy">
                        {item.title}
                      </span>
                      <span className="text-sm text-muted-foreground">{item.date}</span>
                    </span>
                  </Link>
                ))}
            </div>
            <Link
              to="/blog"
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary"
            >
              All guides <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="rounded-2xl bg-navy p-6 text-navy-foreground">
            <h2 className="text-lg font-bold">Talk to a specialist</h2>
            <p className="mt-1 text-sm text-navy-foreground/75">{store.hours[0]}</p>
            <a
              href={store.phoneHref}
              className="mt-4 flex h-12 items-center justify-center gap-2 rounded-xl bg-success font-semibold text-success-foreground hover:bg-success/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-success/50 focus-visible:ring-offset-2 focus-visible:ring-offset-navy"
            >
              <Phone className="size-4" aria-hidden="true" />
              {store.phone}
            </a>
            <Link
              to="/shop"
              className="mt-3 flex items-center justify-center gap-1 text-sm font-semibold hover:text-success"
            >
              Browse concentrators <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
