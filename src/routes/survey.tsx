import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Info,
  Medal,
  Phone,
  RotateCcw,
  Scale,
  ShoppingCart,
  Sparkles,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { brandName, money, store, useCatalogVersion } from "@/lib/catalog";
import { useCart } from "@/components/site/cart";
import {
  answerNotices,
  emptyAnswers,
  matchSummary,
  quizIntro,
  quizQuestions,
  rankProducts,
  scenarioPicks,
  validateContact,
  type ContactErrors,
  type ContactField,
  type QuizAnswerValue,
  type QuizAnswers,
  type RankedProduct,
} from "@/lib/survey";
import { Crumbs } from "@/components/site/Blocks";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/survey")({
  head: () => ({
    meta: [
      { title: "Oxygen Therapy Quiz — Find Your Concentrator | O2 Go" },
      { name: "description", content: "Answer ten scenario questions about how you use oxygen, your flow setting and budget to get a ranked list of the best portable oxygen concentrators for you." },
      { property: "og:title", content: "Oxygen Therapy Quiz — Find Your Concentrator" },
      { property: "og:description", content: "A few brief questions tell us which oxygen concentrator is best for you. Every device we stock is ranked and scored." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Survey,
});

const CONTACT_STEP = quizQuestions.length;
const TOTAL_STEPS = quizQuestions.length + 1;

const rankStyles = [
  { label: "Best match", icon: Trophy, ring: "border-success", badge: "bg-success text-success-foreground" },
  { label: "Runner-up", icon: Medal, ring: "border-primary/40", badge: "bg-sky text-primary" },
  { label: "Third place", icon: Medal, ring: "border-border", badge: "bg-canvas text-navy" },
];

const freshAnswers = (): QuizAnswers => ({ picks: {}, contact: { ...emptyAnswers.contact } });

type ContactKey = keyof QuizAnswers["contact"];

function Survey() {
  useCatalogVersion();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswers>(freshAnswers);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [submitted, setSubmitted] = useState(false);

  const ranked = useMemo(() => rankProducts(answers), [answers]);
  const question = step < quizQuestions.length ? quizQuestions[step] : undefined;
  const selectedValue = question ? (answers.picks[question.id] ?? null) : null;
  const selectedOption = question?.options.find((option) => option.value === selectedValue);
  const contactValid = useMemo(() => Object.keys(validateContact(answers.contact)).length === 0, [answers.contact]);
  const progress = Math.round(((step + 1) / TOTAL_STEPS) * 100);

  const selectOption = (value: QuizAnswerValue) => {
    if (!question) return;
    const id = question.id;
    setAnswers((prev) => ({ ...prev, picks: { ...prev.picks, [id]: value } }));
  };

  const updateContact = (key: ContactKey, value: string) => {
    setAnswers((prev) => {
      const contact = { ...prev.contact };
      contact[key] = value;
      return { ...prev, contact };
    });
    if (key !== "comments") {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const validateField = (key: ContactField) => {
    const found = validateContact(answers.contact)[key];
    setErrors((prev) => {
      const next = { ...prev };
      if (found) next[key] = found;
      else delete next[key];
      return next;
    });
  };

  const goNext = () => setStep((current) => Math.min(CONTACT_STEP, current + 1));
  const goBack = () => setStep((current) => Math.max(0, current - 1));
  const scrollTop = () => {
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = validateContact(answers.contact);
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSubmitted(true);
    scrollTop();
  };

  const restart = () => {
    setAnswers(freshAnswers());
    setErrors({});
    setStep(0);
    setSubmitted(false);
    scrollTop();
  };

  if (submitted) {
    return <Results ranked={ranked} answers={answers} onRetake={restart} />;
  }

  const fieldClass = (invalid: boolean) =>
    cn(
      "h-12 w-full rounded-xl border bg-background px-3.5 text-navy outline-none transition-colors focus:border-primary",
      invalid ? "border-highlight" : "border-border",
    );

  return (
    <div className="container-x py-10">
      <Crumbs items={[{ label: "Oxygen Quiz" }]} />

      <div className="mt-4 max-w-3xl animate-fade-up">
        <h1 className="text-3xl font-extrabold text-navy md:text-4xl">Oxygen Therapy Quiz</h1>
        <span className="mt-3 block h-1 w-12 rounded-full bg-success" />
        <p className="mt-3 text-muted-foreground">{quizIntro}</p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="card-soft overflow-hidden">
          <div className="border-b border-border bg-canvas p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-muted-foreground">
              <span>
                {question ? `Question ${step + 1} of ${quizQuestions.length}` : "Contact information"}
              </span>
              <span className="tabular-nums">
                Step {step + 1} of {TOTAL_STEPS}
              </span>
            </div>
            <div
              className="mt-2 h-2 overflow-hidden rounded-full bg-background"
              role="progressbar"
              aria-label="Quiz progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <div
                className="h-full rounded-full bg-success transition-[width] duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {question ? (
            <div key={step} className="p-6 md:p-8 animate-fade-up">
              <h2 className="text-2xl font-extrabold text-navy md:text-3xl">{question.title}</h2>
              <p className="mt-1 text-muted-foreground">{question.help}</p>

              <div className="mt-6 grid gap-3 sm:grid-cols-2" role="group" aria-label={question.title}>
                {question.options.map((option) => {
                  const active = selectedValue === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => selectOption(option.value)}
                      aria-pressed={active}
                      className={cn(
                        "flex items-start justify-between gap-4 rounded-xl border-2 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                        active ? "border-primary bg-sky" : "border-border",
                      )}
                    >
                      <span>
                        <span className="block font-semibold text-navy">{option.label}</span>
                        {option.hint && (
                          <span className="mt-0.5 block text-sm text-muted-foreground">{option.hint}</span>
                        )}
                      </span>
                      <span
                        className={cn(
                          "grid size-7 shrink-0 place-items-center rounded-full border-2",
                          active ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground",
                        )}
                        aria-hidden="true"
                      >
                        {active ? <Check className="size-4" /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedOption?.notice && (
                <div className="mt-4 flex gap-3 rounded-xl border border-primary/20 bg-sky p-4 animate-fade-in">
                  <Info className="mt-0.5 size-5 shrink-0 text-primary" />
                  <p className="text-sm text-navy">{selectedOption.notice}</p>
                </div>
              )}

              <div className="mt-6 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={goBack}
                  disabled={step === 0}
                  className="inline-flex h-11 items-center gap-2 rounded-xl px-4 font-semibold text-muted-foreground hover:text-navy disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowLeft className="size-4" /> Back
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  disabled={!selectedValue}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-6 font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next <ArrowRight className="size-4" />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="p-6 md:p-8 animate-fade-up">
              <h2 className="text-2xl font-extrabold text-navy md:text-3xl">Contact Information</h2>
              <p className="mt-1 text-muted-foreground">
                Add your details and we'll show your ranked match. Comments are optional.
              </p>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <label htmlFor="quiz-name" className="block">
                  <span className="text-sm font-semibold text-navy">Name</span>
                  <input
                    id="quiz-name"
                    value={answers.contact.name}
                    onChange={(event) => updateContact("name", event.target.value)}
                    onBlur={() => validateField("name")}
                    autoComplete="name"
                    placeholder="Jane Smith"
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? "quiz-name-error" : undefined}
                    className={cn(fieldClass(Boolean(errors.name)), "mt-1.5")}
                  />
                  {errors.name && (
                    <span id="quiz-name-error" className="mt-1 block text-sm text-highlight">
                      {errors.name}
                    </span>
                  )}
                </label>

                <label htmlFor="quiz-phone" className="block">
                  <span className="text-sm font-semibold text-navy">Phone Number</span>
                  <input
                    id="quiz-phone"
                    type="tel"
                    value={answers.contact.phone}
                    onChange={(event) => updateContact("phone", event.target.value)}
                    onBlur={() => validateField("phone")}
                    autoComplete="tel"
                    placeholder="(555) 123-4567"
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby={errors.phone ? "quiz-phone-error" : undefined}
                    className={cn(fieldClass(Boolean(errors.phone)), "mt-1.5")}
                  />
                  {errors.phone && (
                    <span id="quiz-phone-error" className="mt-1 block text-sm text-highlight">
                      {errors.phone}
                    </span>
                  )}
                </label>

                <label htmlFor="quiz-email" className="block sm:col-span-2">
                  <span className="text-sm font-semibold text-navy">Email</span>
                  <input
                    id="quiz-email"
                    type="email"
                    value={answers.contact.email}
                    onChange={(event) => updateContact("email", event.target.value)}
                    onBlur={() => validateField("email")}
                    autoComplete="email"
                    placeholder="jane@example.com"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? "quiz-email-error" : undefined}
                    className={cn(fieldClass(Boolean(errors.email)), "mt-1.5")}
                  />
                  {errors.email && (
                    <span id="quiz-email-error" className="mt-1 block text-sm text-highlight">
                      {errors.email}
                    </span>
                  )}
                </label>

                <label htmlFor="quiz-comments" className="block sm:col-span-2">
                  <span className="text-sm font-semibold text-navy">
                    Comments <span className="font-normal text-muted-foreground">(optional)</span>
                  </span>
                  <textarea
                    id="quiz-comments"
                    rows={4}
                    value={answers.contact.comments}
                    onChange={(event) => updateContact("comments", event.target.value)}
                    placeholder="Flow setting, travel plans or anything else we should know."
                    className={cn(fieldClass(false), "mt-1.5 h-auto resize-y py-3")}
                  />
                </label>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={goBack}
                  className="inline-flex h-11 items-center gap-2 rounded-xl px-4 font-semibold text-muted-foreground hover:text-navy"
                >
                  <ArrowLeft className="size-4" /> Back
                </button>
                <div className="flex flex-col items-end gap-1">
                  <button
                    type="submit"
                    disabled={!contactValid}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-success px-6 font-bold text-success-foreground hover:bg-success/90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Submit <ArrowRight className="size-4" />
                  </button>
                  {!contactValid && (
                    <span className="text-xs text-muted-foreground">Complete name, phone and email to continue.</span>
                  )}
                </div>
              </div>
            </form>
          )}
        </div>

        <aside className="space-y-5">
          <div className="rounded-2xl bg-navy p-6 text-navy-foreground">
            <Sparkles className="size-6 text-success" />
            <h2 className="mt-3 text-lg font-bold">How the quiz works</h2>
            <ul className="mt-3 space-y-2 text-sm text-navy-foreground/80">
              <li className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success" />
                Ten scenario questions plus your contact details.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success" />
                Every concentrator is ranked and scored, 55–99%.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success" />
                Results update instantly — nothing is sent.
              </li>
            </ul>
          </div>
          <div className="card-soft p-6">
            <h2 className="text-lg font-bold text-navy">Need help now?</h2>
            <p className="mt-1 text-sm text-muted-foreground">Our specialists answer in one call.</p>
            <a
              href={store.phoneHref}
              className="mt-4 flex h-11 items-center justify-center gap-2 rounded-xl bg-success font-semibold text-success-foreground hover:bg-success/90"
            >
              <Phone className="size-4" />
              {store.phone}
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Results({
  ranked,
  answers,
  onRetake,
}: {
  ranked: RankedProduct[];
  answers: QuizAnswers;
  onRetake: () => void;
}) {
  const { addProduct } = useCart();
  const best = ranked[0];
  if (!best) return null;

  const runnersUp = ranked.slice(1, 3);
  const others = ranked.slice(3);
  const firstName = answers.contact.name.trim().split(/\s+/)[0] || "there";
  const notices = answerNotices(answers);
  const summary = matchSummary(answers);
  const scenario = scenarioPicks(answers);

  const addToCart = (rankedProduct: RankedProduct) => {
    addProduct(rankedProduct.product);
    toast.success(`${rankedProduct.product.name} added to cart`);
  };

  return (
    <div className="container-x py-10">
      <Crumbs items={[{ label: "Oxygen Quiz" }]} />

      <section className="animate-pop mt-6 overflow-hidden rounded-3xl bg-linear-to-br from-navy to-primary px-6 py-8 text-navy-foreground md:px-10 md:py-10">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-success text-success-foreground">
            <Trophy className="size-8" />
          </span>
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-navy-foreground/70">Your quiz results</p>
            <h1 className="mt-1 text-3xl font-extrabold md:text-4xl">Congratulations, {firstName}!</h1>
            <p className="mt-2 max-w-2xl text-navy-foreground/80">
              We scored all {ranked.length} concentrators against your answers. Your best match is the{" "}
              <strong className="text-navy-foreground">{best.product.name}</strong>.
            </p>
          </div>
        </div>
        <div className="mt-5 rounded-2xl bg-navy-foreground/10 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-success">Why this matches you</p>
          <p className="mt-1 text-sm leading-relaxed text-navy-foreground/90">{summary}</p>
          {scenario.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {scenario.map((pick) => (
                <span
                  key={pick.id}
                  className="rounded-full bg-navy-foreground/15 px-2.5 py-1 text-[11px] font-semibold text-navy-foreground/90"
                >
                  {pick.label}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      <article className="card-soft mt-6 grid gap-6 border-2 border-success p-5 md:grid-cols-[minmax(0,300px)_1fr] md:p-7 animate-fade-up">
        <div className="relative">
          <img
            src={best.product.image}
            alt={best.product.fullName}
            className="aspect-square w-full rounded-2xl bg-canvas object-contain p-3"
          />
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-success px-3 py-1 text-xs font-bold text-success-foreground">
            <Trophy className="size-3.5" /> #1 Best match
          </span>
        </div>

        <div className="flex min-w-0 flex-col">
          <p className="text-xs font-bold uppercase tracking-wider text-primary">By {brandName(best.product.brand)}</p>
          <h2 className="mt-1 text-2xl font-extrabold leading-tight text-navy md:text-3xl">
            {best.product.fullName}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">{best.product.tagline}</p>

          <dl className="mt-4 grid grid-cols-3 gap-2">
            {[
              { label: "Weight", value: `${best.product.weight} lb` },
              { label: "Battery", value: best.product.battery },
              { label: "Settings", value: best.product.settings },
            ].map((spec) => (
              <div key={spec.label} className="rounded-xl border border-border bg-canvas px-3 py-2">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{spec.label}</dt>
                <dd className="mt-0.5 text-sm font-bold text-navy">{spec.value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Price</p>
              <p className="text-2xl font-extrabold tabular-nums text-navy">{money(best.product.price)}</p>
            </div>
            <div className="w-full min-w-[180px] flex-1 sm:max-w-xs">
              <div className="flex items-center justify-between text-sm font-bold">
                <span className="text-success">{best.percent}% match</span>
                <span className="font-semibold text-muted-foreground">#1 of {ranked.length}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-canvas">
                <div
                  className="h-full rounded-full bg-success transition-[width] duration-700"
                  style={{ width: `${best.percent}%` }}
                />
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => addToCart(best)}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-success px-5 font-semibold text-success-foreground hover:bg-success/90"
            >
              <ShoppingCart className="size-4" /> Add to Cart
            </button>
            <Link
              to="/products/$slug"
              params={{ slug: best.product.slug }}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90"
            >
              View device <ArrowRight className="size-4" />
            </Link>
            <Link
              to="/compare"
              className="inline-flex h-11 items-center gap-2 rounded-xl border-2 border-primary/25 px-5 font-semibold text-primary hover:border-primary"
            >
              <Scale className="size-4" /> Compare
            </Link>
          </div>
        </div>
      </article>

      {notices.length > 0 && (
        <div className="mt-4 grid gap-2">
          {notices.map((notice) => (
            <p key={notice} className="flex gap-2 rounded-xl border border-primary/20 bg-sky p-4 text-sm text-navy">
              <Info className="mt-0.5 size-5 shrink-0 text-primary" />
              {notice}
            </p>
          ))}
        </div>
      )}

      <div className="mt-8 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-navy">Also a strong fit</h2>
          <p className="text-sm text-muted-foreground">The next two devices in your ranked results.</p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {runnersUp.map((entry, index) => {
          const style = rankStyles[index + 1] ?? rankStyles[2]!;
          const Icon = style.icon;
          return (
            <article
              key={entry.product.slug}
              className={cn("card-soft flex gap-4 border-2 p-4 animate-fade-up", style.ring)}
              style={{ animationDelay: `${index * 120}ms` }}
            >
              <img
                src={entry.product.image}
                alt={entry.product.fullName}
                loading="lazy"
                className="size-24 shrink-0 rounded-xl bg-canvas object-contain p-1"
              />
              <div className="min-w-0 flex-1">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider",
                    style.badge,
                  )}
                >
                  <Icon className="size-3.5" />#{entry.rank} {style.label}
                </span>
                <p className="mt-2 text-xs font-bold uppercase tracking-wider text-primary">
                  {brandName(entry.product.brand)}
                </p>
                <h3 className="truncate font-extrabold text-navy" title={entry.product.fullName}>
                  {entry.product.name}
                </h3>
                <p className="truncate text-xs text-muted-foreground">
                  {entry.product.weight} lb · {entry.product.battery} · {entry.product.maxSetting} settings
                </p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="font-extrabold tabular-nums text-navy">{money(entry.product.price)}</span>
                  <span className="text-sm font-bold text-success">{entry.percent}% match</span>
                </div>
                <Link
                  to="/products/$slug"
                  params={{ slug: entry.product.slug }}
                  className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                >
                  View device <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      <section className="card-soft mt-8 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-navy">Other matches</h2>
          <Link to="/shop" className="text-sm font-semibold text-primary hover:underline">
            Browse all devices
          </Link>
        </div>
        <ul className="mt-2 divide-y divide-border">
          {others.map((entry) => (
            <li key={entry.product.slug} className="flex items-center gap-3 py-3">
              <span className="w-8 shrink-0 text-sm font-bold tabular-nums text-muted-foreground">#{entry.rank}</span>
              <img
                src={entry.product.image}
                alt=""
                loading="lazy"
                className="size-12 shrink-0 rounded-lg bg-canvas object-contain p-1"
              />
              <div className="min-w-0 flex-1">
                <Link
                  to="/products/$slug"
                  params={{ slug: entry.product.slug }}
                  className="block truncate font-semibold text-navy hover:text-primary"
                >
                  {entry.product.name}
                </Link>
                <p className="truncate text-xs text-muted-foreground">
                  {entry.product.weight} lb · {entry.product.battery} · {entry.product.settings} settings
                </p>
              </div>
              <span className="hidden shrink-0 text-sm font-semibold tabular-nums text-navy sm:block">
                {money(entry.product.price)}
              </span>
              <span className="w-14 shrink-0 text-right text-sm font-bold tabular-nums text-success">
                {entry.percent}%
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="card-soft mt-8 flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-mint text-success">
            <Phone className="size-5" />
          </span>
          <div>
            <p className="font-bold text-navy">Want a specialist to confirm your match?</p>
            <p className="text-sm text-muted-foreground">
              We check the device against your prescription and flow setting at no cost.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 md:justify-end">
          <a
            href={store.phoneHref}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Phone className="size-4" />
            {store.phone}
          </a>
          <button
            type="button"
            onClick={onRetake}
            className="inline-flex h-11 items-center gap-2 rounded-xl border-2 border-primary/25 px-5 font-semibold text-primary hover:border-primary"
          >
            <RotateCcw className="size-4" /> Retake quiz
          </button>
        </div>
      </div>
    </div>
  );
}
