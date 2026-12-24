import { useRef, useState } from "react";
import { CircleCheck, Clock, Mail, Phone, Send, ShieldCheck } from "lucide-react";
import { store, useCatalogVersion } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const topics = [
  "Product advice",
  "Prescription help",
  "Order status",
  "Billing/insurance",
  "Something else",
] as const;

type Topic = (typeof topics)[number];
type Fields = { name: string; phone: string; email: string; topic: "" | Topic; message: string };
type Errors = Partial<Record<keyof Fields, string>>;

const emptyFields: Fields = { name: "", phone: "", email: "", topic: "", message: "" };

function validateField(key: keyof Fields, fields: Fields): string | undefined {
  switch (key) {
    case "name": {
      const name = fields.name.trim();
      if (!name) return "Please enter your name.";
      if (name.length < 2) return "Please enter your full name (at least 2 characters).";
      return;
    }
    case "phone": {
      const digits = fields.phone.replace(/\D/g, "");
      if (!digits) return "Please enter a phone number so a specialist can reach you.";
      if (digits.length < 10)
        return "Please enter a 10-digit phone number, for example (555) 123-4567.";
      if (digits.length > 15) return "That phone number looks too long — please check it.";
      return;
    }
    case "email": {
      const email = fields.email.trim();
      if (!email) return "Please enter your email address.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))
        return "That email address does not look right — please check it.";
      return;
    }
    case "topic":
      if (!fields.topic) return "Choose the topic that best matches your question.";
      return;
    case "message": {
      const message = fields.message.trim();
      if (!message) return "Please tell us how we can help.";
      if (message.length < 10) return "Please add a few more details (at least 10 characters).";
      return;
    }
  }
}

function validateAll(fields: Fields): Errors {
  const errors: Errors = {};
  (Object.keys(fields) as (keyof Fields)[]).forEach((key) => {
    const error = validateField(key, fields);
    if (error) errors[key] = error;
  });
  return errors;
}

export function ContactForm() {
  useCatalogVersion();
  const [fields, setFields] = useState<Fields>(emptyFields);
  const [errors, setErrors] = useState<Errors>({});
  const [sent, setSent] = useState(false);
  const [reference, setReference] = useState("");
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  const update = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    setFields((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const handleBlur = (key: keyof Fields) => {
    const error = validateField(key, fields);
    setErrors((current) => ({ ...current, [key]: error }));
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = validateAll(fields);
    setErrors(next);

    const firstInvalid = (Object.keys(fields) as (keyof Fields)[]).find((key) => next[key]);
    if (firstInvalid) {
      window.requestAnimationFrame(() => {
        formRef.current?.querySelector<HTMLElement>(`#contact-${firstInvalid}`)?.focus();
      });
      return;
    }

    void send();
  };

  const send = async () => {
    setSending(true);
    setServerError("");
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: fields.name.trim(),
          email: fields.email.trim(),
          phone: fields.phone.trim(),
          topic: fields.topic,
          message: fields.message.trim(),
          contactPreference: "email",
          source: "contact-page",
          pagePath: window.location.pathname,
          attribution: (() => {
            const p = new URLSearchParams(window.location.search);
            return {
              utmSource: p.get("utm_source") || "",
              utmMedium: p.get("utm_medium") || "",
              utmCampaign: p.get("utm_campaign") || "",
              utmTerm: p.get("utm_term") || "",
              utmContent: p.get("utm_content") || "",
              referrer: document.referrer || "",
            };
          })(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        id?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setServerError(data.error ?? "Could not send your message. Please try again.");
        return;
      }
      setReference(`O2G-LEAD-${String(data.id ?? 0).padStart(5, "0")}`);
      setSent(true);
    } catch {
      setServerError("Network error — please check your connection and try again.");
    } finally {
      setSending(false);
    }
  };

  const reset = () => {
    setFields(emptyFields);
    setErrors({});
    setReference("");
    setSent(false);
    setServerError("");
  };

  if (sent) {
    const firstName = fields.name.trim().split(/\s+/)[0] ?? fields.name.trim();
    return (
      <div className="card-soft p-6 animate-pop md:p-8" role="status" aria-live="polite">
        <span className="grid size-14 place-items-center rounded-full bg-mint text-success">
          <CircleCheck className="size-7" />
        </span>
        <h2 className="mt-4 text-2xl font-extrabold text-navy md:text-3xl">Thanks, {firstName}.</h2>
        <p className="mt-2 text-lg text-muted-foreground">
          A specialist will reply within one business day.
        </p>

        <div className="mt-6 rounded-2xl border border-border bg-canvas p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Your reference number
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-navy">{reference}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            We will use <span className="font-semibold text-navy">{fields.email.trim()}</span> or
            call <span className="font-semibold text-navy">{fields.phone.trim()}</span>. Mention{" "}
            {reference} if you call us.
          </p>
          <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-sky px-3 py-1 text-sm font-semibold text-primary">
            {fields.topic}
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href={store.phoneHref}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Phone className="size-4" /> Call {store.phone}
          </a>
          <button
            type="button"
            onClick={reset}
            className="h-11 rounded-xl border-2 border-primary/25 px-5 font-semibold text-primary hover:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            Send another message
          </button>
        </div>
      </div>
    );
  }

  const control = (key: keyof Fields) =>
    cn(
      "w-full rounded-xl border bg-background px-3.5 text-navy outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/20",
      errors[key] ? "border-highlight" : "border-border",
    );

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="card-soft p-6 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy">Send us a message</h2>
          <p className="mt-1 text-sm text-muted-foreground">Fields marked * are required.</p>
        </div>
        <p className="inline-flex items-center gap-1.5 rounded-full bg-mint px-3 py-1 text-xs font-bold text-success">
          <Clock className="size-3.5" /> Replies within 1 business day
        </p>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className="text-sm font-semibold text-navy">
            Full name{" "}
            <span className="text-highlight" aria-hidden="true">
              *
            </span>
            <span className="sr-only"> (required)</span>
          </label>
          <input
            id="contact-name"
            name="name"
            value={fields.name}
            onChange={(event) => update("name", event.target.value)}
            onBlur={() => handleBlur("name")}
            autoComplete="name"
            placeholder="Jane Smith"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "contact-name-error" : undefined}
            className={cn(control("name"), "mt-1.5 h-12")}
          />
          {errors.name && (
            <p
              id="contact-name-error"
              role="alert"
              className="mt-1.5 text-sm font-medium text-highlight"
            >
              {errors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="contact-phone" className="text-sm font-semibold text-navy">
            Phone{" "}
            <span className="text-highlight" aria-hidden="true">
              *
            </span>
            <span className="sr-only"> (required)</span>
          </label>
          <input
            id="contact-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            value={fields.phone}
            onChange={(event) => update("phone", event.target.value)}
            onBlur={() => handleBlur("phone")}
            autoComplete="tel"
            placeholder="(555) 123-4567"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? "contact-phone-error" : undefined}
            className={cn(control("phone"), "mt-1.5 h-12")}
          />
          {errors.phone && (
            <p
              id="contact-phone-error"
              role="alert"
              className="mt-1.5 text-sm font-medium text-highlight"
            >
              {errors.phone}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="contact-email" className="text-sm font-semibold text-navy">
            Email{" "}
            <span className="text-highlight" aria-hidden="true">
              *
            </span>
            <span className="sr-only"> (required)</span>
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            inputMode="email"
            value={fields.email}
            onChange={(event) => update("email", event.target.value)}
            onBlur={() => handleBlur("email")}
            autoComplete="email"
            placeholder="jane@example.com"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "contact-email-error" : undefined}
            className={cn(control("email"), "mt-1.5 h-12")}
          />
          {errors.email && (
            <p
              id="contact-email-error"
              role="alert"
              className="mt-1.5 text-sm font-medium text-highlight"
            >
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="contact-topic" className="text-sm font-semibold text-navy">
            How can we help?{" "}
            <span className="text-highlight" aria-hidden="true">
              *
            </span>
            <span className="sr-only"> (required)</span>
          </label>
          <select
            id="contact-topic"
            name="topic"
            value={fields.topic}
            onChange={(event) => update("topic", event.target.value as Fields["topic"])}
            onBlur={() => handleBlur("topic")}
            required
            aria-required="true"
            aria-invalid={Boolean(errors.topic)}
            aria-describedby={errors.topic ? "contact-topic-error" : undefined}
            className={cn(
              control("topic"),
              "mt-1.5 h-12",
              !fields.topic && "text-muted-foreground",
            )}
          >
            <option value="" disabled>
              Select a topic…
            </option>
            {topics.map((topic) => (
              <option key={topic} value={topic}>
                {topic}
              </option>
            ))}
          </select>
          {errors.topic && (
            <p
              id="contact-topic-error"
              role="alert"
              className="mt-1.5 text-sm font-medium text-highlight"
            >
              {errors.topic}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4">
        <label htmlFor="contact-message" className="text-sm font-semibold text-navy">
          Message / comments{" "}
          <span className="text-highlight" aria-hidden="true">
            *
          </span>
          <span className="sr-only"> (required)</span>
        </label>
        <textarea
          id="contact-message"
          name="message"
          value={fields.message}
          onChange={(event) => update("message", event.target.value)}
          onBlur={() => handleBlur("message")}
          rows={5}
          maxLength={1200}
          placeholder="Tell us about your device, flow setting, prescription or order number."
          required
          aria-required="true"
          aria-invalid={Boolean(errors.message)}
          aria-describedby={errors.message ? "contact-message-error" : "contact-message-hint"}
          className={cn(control("message"), "mt-1.5 resize-y py-3")}
        />
        <div className="mt-1.5 flex flex-wrap items-start justify-between gap-2">
          {errors.message ? (
            <p
              id="contact-message-error"
              role="alert"
              className="text-sm font-medium text-highlight"
            >
              {errors.message}
            </p>
          ) : (
            <p id="contact-message-hint" className="text-sm text-muted-foreground">
              Include your order number if you have one.
            </p>
          )}
          <p className="ml-auto text-xs text-muted-foreground">{fields.message.length}/1200</p>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="inline-flex max-w-sm items-start gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
          Your details are only used to answer this request. No marketing, ever.
        </p>
        <button
          type="submit"
          disabled={sending}
          className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-success px-6 font-bold text-success-foreground hover:bg-success/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-success/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Send className="size-4" /> {sending ? "Sending…" : "Send message"}
        </button>
      </div>

      {serverError && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-highlight/40 bg-highlight/10 px-4 py-3 text-sm font-semibold text-highlight"
        >
          {serverError}
        </p>
      )}

      <p className="mt-4 inline-flex items-center gap-2 text-sm text-muted-foreground">
        <Mail className="size-4 text-primary" />
        <a href={`mailto:${store.email}`} className="font-semibold text-primary hover:underline">
          {store.email}
        </a>
      </p>
    </form>
  );
}
