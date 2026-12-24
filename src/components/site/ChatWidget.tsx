import { useCallback, useEffect, useRef, useState } from "react";
import { Bot, MessageCircle, Send, X } from "lucide-react";
import { store, useCatalogVersion } from "@/lib/catalog";
import { cn } from "@/lib/utils";

type ChatMessage = { role: "user" | "assistant"; content: string };

type IntakeField = {
  id: string;
  label: string;
  key: string;
  type: "text" | "email" | "tel" | "number" | "textarea";
  required: boolean;
};

type IntakeConfig = {
  enabled: boolean;
  skippable: boolean;
  fields: IntakeField[];
};

const DEFAULT_GREETING =
  "Hi! I'm the O2 Go assistant. Ask me about oxygen concentrators, pricing, prescriptions, shipping or orders.";
const DEFAULT_QUICK_REPLIES = [
  "Compare products",
  "Prescription help",
  "Shipping time",
  "Track my order",
];

function newSessionId(): string {
  try {
    return `o2g-${crypto.randomUUID()}`;
  } catch {
    return `o2g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function ChatWidget() {
  useCatalogVersion();
  const [open, setOpen] = useState(false);
  // Chat history lives only in this page instance — a refresh clears everything.
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [greeting, setGreeting] = useState(DEFAULT_GREETING);
  const [quickReplies, setQuickReplies] = useState<string[]>(DEFAULT_QUICK_REPLIES);
  const [intakeCfg, setIntakeCfg] = useState<IntakeConfig>({
    enabled: false,
    skippable: true,
    fields: [],
  });
  const [intake, setIntake] = useState<Record<string, string>>({});
  const [intakeDone, setIntakeDone] = useState(false);
  const [intakeError, setIntakeError] = useState("");
  const [status, setStatus] = useState<"open" | "handoff_requested" | "agent" | "closed">("open");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sessionIdRef = useRef("");
  if (!sessionIdRef.current) sessionIdRef.current = newSessionId();

  // Load the assistant config (greeting, quick replies, intake form).
  useEffect(() => {
    let cancelled = false;
    fetch("/api/chat")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (data: { greeting?: string; quickReplies?: string[]; intake?: IntakeConfig } | null) => {
          if (cancelled || !data) return;
          if (typeof data.greeting === "string" && data.greeting.trim() !== "") {
            setGreeting(data.greeting.trim());
          }
          if (Array.isArray(data.quickReplies) && data.quickReplies.length > 0) {
            setQuickReplies(data.quickReplies);
          }
          if (data.intake && typeof data.intake === "object") {
            setIntakeCfg({
              enabled: Boolean(data.intake.enabled),
              skippable: data.intake.skippable !== false,
              fields: Array.isArray(data.intake.fields) ? data.intake.fields : [],
            });
          }
        },
      )
      .catch(() => {
        /* keep defaults */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Open the assistant from other page buttons (e.g. "Need help?" at checkout).
  useEffect(() => {
    const onOpen = (event: Event) => {
      setOpen(true);
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      if (detail?.message) {
        setDraft(detail.message);
      }
    };
    window.addEventListener("o2go:open-chat", onOpen);
    return () => window.removeEventListener("o2go:open-chat", onOpen);
  }, []);

  // Seed the welcome message once the greeting is known.
  useEffect(() => {
    setMessages((current) => {
      if (current.length > 0) return current;
      return [{ role: "assistant", content: greeting }];
    });
  }, [greeting]);

  useEffect(() => {
    if (!open) return;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending, open, intakeDone]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open, intakeDone]);

  // Poll the server for agent replies while a handoff is active.
  useEffect(() => {
    if (!open || (status !== "handoff_requested" && status !== "agent")) return;
    let cancelled = false;
    const poll = () => {
      fetch(`/api/chat/session?sessionId=${encodeURIComponent(sessionIdRef.current)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              status?: typeof status;
              messages?: { sender: string; content: string }[];
            } | null,
          ) => {
            if (cancelled || !data) return;
            if (data.status) setStatus(data.status);
            if (Array.isArray(data.messages)) {
              // Merge server-side agent messages into the local view.
              const agentMessages = data.messages
                .filter((m) => m.sender === "agent" || m.sender === "ai")
                .map((m) => ({ role: "assistant" as const, content: m.content }));
              setMessages((current) => {
                const merged = [...current];
                for (const msg of agentMessages) {
                  const exists = merged.some(
                    (x) => x.role === "assistant" && x.content === msg.content,
                  );
                  if (!exists) merged.push(msg);
                }
                return merged;
              });
            }
          },
        )
        .catch(() => {
          /* retry next tick */
        });
    };
    poll();
    const timer = window.setInterval(poll, 3500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open, status]);

  const send = useCallback(
    async (text: string) => {
      const value = text.trim();
      if (!value || sending) return;
      setDraft("");
      setError("");
      const next = [...messages, { role: "user" as const, content: value }];
      setMessages(next);
      setSending(true);
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            messages: next.slice(-12),
            intake,
            sessionId: sessionIdRef.current,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          reply?: string;
          message?: string;
          status?: typeof status;
          provider?: string;
        };
        if (!res.ok) {
          throw new Error(data.message ?? "The assistant is unavailable right now.");
        }
        if (data.status) setStatus(data.status);
        if (data.reply) {
          setMessages((current) => [...current, { role: "assistant", content: data.reply! }]);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not reach the assistant. Please try again.",
        );
      } finally {
        setSending(false);
      }
    },
    [messages, sending, intake],
  );

  const startWithIntake = (skipped: boolean) => {
    if (!skipped) {
      for (const f of intakeCfg.fields) {
        if (f.required && !(intake[f.key] ?? "").trim()) {
          setIntakeError(`Please fill in ${f.label}.`);
          return;
        }
      }
    }
    setIntakeError("");
    setIntakeDone(true);
    if (skipped) {
      setIntake({});
    }
  };

  const showIntake = intakeCfg.enabled && !intakeDone && intakeCfg.fields.length > 0;
  const visibleMessages =
    messages.length > 0 ? messages : [{ role: "assistant" as const, content: greeting }];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close chat assistant" : "Open chat assistant"}
        aria-expanded={open}
        className={cn(
          "fixed bottom-5 right-5 z-50 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105",
          open && "scale-0 opacity-0",
        )}
      >
        <MessageCircle className="size-6" />
      </button>

      <div
        role="dialog"
        aria-label="O2 Go assistant"
        className={cn(
          "fixed bottom-5 right-5 z-50 flex w-[min(92vw,380px)] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl transition-all duration-200",
          open
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none translate-y-4 opacity-0",
        )}
        style={{ maxHeight: "min(78vh, 640px)" }}
      >
        <header className="flex items-center gap-3 border-b border-border bg-primary px-4 py-3 text-primary-foreground">
          <span className="grid size-9 place-items-center rounded-full bg-white/15">
            <Bot className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold leading-tight">{store.name || "O2 Go"} Assistant</p>
            <p className="truncate text-xs opacity-80">
              {status === "agent"
                ? "Live agent connected"
                : status === "handoff_requested"
                  ? "Connecting you to an agent…"
                  : sending
                    ? "Typing…"
                    : "Online · replies instantly"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close chat"
            className="grid size-8 place-items-center rounded-full hover:bg-white/15"
          >
            <X className="size-4" />
          </button>
        </header>

        {showIntake ? (
          <form
            className="flex-1 space-y-3 overflow-y-auto bg-canvas/40 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              startWithIntake(false);
            }}
          >
            <p className="text-sm font-semibold text-navy">
              Before we start, tell us a bit about you
            </p>
            {intakeCfg.fields.map((f) => (
              <label key={f.id} className="block text-xs font-semibold text-navy">
                {f.label}
                {f.required && <span className="text-red-600"> *</span>}
                {f.type === "textarea" ? (
                  <textarea
                    value={intake[f.key] ?? ""}
                    onChange={(e) =>
                      setIntake((current) => ({ ...current, [f.key]: e.target.value }))
                    }
                    rows={2}
                    className="mt-1 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                ) : (
                  <input
                    type={f.type}
                    value={intake[f.key] ?? ""}
                    onChange={(e) =>
                      setIntake((current) => ({ ...current, [f.key]: e.target.value }))
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                )}
              </label>
            ))}
            {intakeError && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {intakeError}
              </p>
            )}
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                className="h-10 flex-1 rounded-xl bg-primary text-sm font-bold text-primary-foreground hover:bg-primary/90"
              >
                Start chat
              </button>
              {intakeCfg.skippable && (
                <button
                  type="button"
                  onClick={() => startWithIntake(true)}
                  className="h-10 rounded-xl border border-border px-3 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
                >
                  Skip
                </button>
              )}
            </div>
          </form>
        ) : (
          <>
            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-canvas/40 p-4">
              {visibleMessages.map((m, i) => (
                <div
                  key={`${i}-${m.role}-${m.content.slice(0, 12)}`}
                  className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}
                >
                  <div
                    className={cn(
                      "max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                      m.role === "user"
                        ? "rounded-br-md bg-primary text-primary-foreground"
                        : "rounded-bl-md border border-border bg-white text-navy",
                    )}
                  >
                    {m.content}
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-border bg-white px-3.5 py-3">
                    <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:0ms]" />
                    <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:120ms]" />
                    <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:240ms]" />
                  </div>
                </div>
              )}
              {(status === "handoff_requested" || status === "agent") && (
                <p className="rounded-lg bg-sky px-3 py-2 text-xs font-medium text-primary">
                  {status === "agent"
                    ? "A human support agent has joined this chat."
                    : "Connecting you to a human support agent…"}
                </p>
              )}
              {error && (
                <p
                  role="alert"
                  className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                >
                  {error}
                </p>
              )}
            </div>

            {messages.length <= 1 && (
              <div className="flex flex-wrap gap-2 border-t border-border bg-background px-4 py-2.5">
                {quickReplies.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void send(q)}
                    disabled={sending}
                    className="rounded-full border border-primary/30 px-3 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(draft);
              }}
              className="flex items-center gap-2 border-t border-border bg-background p-3"
            >
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type your question…"
                aria-label="Chat message"
                disabled={sending}
                className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-sm text-navy outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={sending || draft.trim() === ""}
                aria-label="Send message"
                className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                <Send className="size-4" />
              </button>
            </form>
          </>
        )}
        <p className="border-t border-border bg-background px-4 py-2 text-center text-[10px] leading-tight text-muted-foreground">
          AI assistant · For medical decisions, consult your doctor · {store.phone}
        </p>
      </div>
    </>
  );
}
