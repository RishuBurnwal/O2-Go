import { createFileRoute } from "@tanstack/react-router";

import { getPool, query, queryOne } from "@/lib/db.server";

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

type ChatMessage = { role: "user" | "assistant"; content: string };

type Product = {
  name: string;
  slug: string;
  brand: string;
  price: number;
  weight: number;
  settings: string;
  battery: string;
  warranty: string;
  short: string;
  stockStatus: string;
};

type AiModel = {
  id: string;
  name?: string;
  protocol?: string;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  maxOutput?: number;
};

async function loadKnowledge() {
  const productRows = await query(
    "SELECT slug, name, brand, price, weight, settings, battery, warranty, short, stock_status FROM products WHERE status = 'published' ORDER BY position",
  );
  const products: Product[] = productRows.map((r) => ({
    slug: String(r["slug"] ?? ""),
    name: String(r["name"] ?? ""),
    brand: String(r["brand"] ?? ""),
    price: Number(r["price"] ?? 0),
    weight: Number(r["weight"] ?? 0),
    settings: String(r["settings"] ?? ""),
    battery: String(r["battery"] ?? ""),
    warranty: String(r["warranty"] ?? ""),
    short: String(r["short"] ?? ""),
    stockStatus: String(r["stock_status"] ?? "available"),
  }));
  const faqRows = await query(
    "SELECT question, answer FROM faqs WHERE is_published = 1 ORDER BY position, id",
  );
  const faqs = faqRows.map((r) => ({
    q: String(r["question"] ?? ""),
    a: String(r["answer"] ?? ""),
  }));
  const settingRows = await query(
    "SELECT `key`, `value` FROM settings WHERE `key` IN ('store.contact','store.hours','store.address')",
  );
  const settings: Record<string, unknown> = {};
  for (const r of settingRows) {
    try {
      settings[String(r["key"])] = JSON.parse(String(r["value"]));
    } catch {
      /* ignore */
    }
  }
  return { products, faqs, settings };
}

async function ensureSession(
  sessionKey: string,
  intake: Record<string, unknown>,
): Promise<{ id: number; status: string }> {
  const name = String(intake["name"] ?? intake["fullname"] ?? "")
    .trim()
    .slice(0, 120);
  const email = String(intake["email"] ?? "")
    .trim()
    .slice(0, 190);
  const phone = String(intake["phone"] ?? "")
    .trim()
    .slice(0, 40);
  const meta = Object.keys(intake).length ? JSON.stringify(intake) : null;
  let row = await queryOne(
    "SELECT id, status FROM ai_chat_sessions WHERE session_key = ? LIMIT 1",
    [sessionKey],
  );
  if (!row) {
    const [result] = await getPool().execute(
      "INSERT INTO ai_chat_sessions (session_key, user_name, user_email, user_phone, meta, last_message_at) VALUES (?, ?, ?, ?, ?, NOW())",
      [sessionKey, name, email, phone, meta],
    );
    const insertId = Number((result as unknown as { insertId?: number }).insertId ?? 0);
    if (name || email || phone) {
      await getPool().execute(
        "INSERT INTO ai_leads (session_key, name, email, phone, fields, source) VALUES (?, ?, ?, ?, ?, 'chatbot')",
        [sessionKey, name, email, phone, meta],
      );
    }
    return { id: insertId, status: "open" };
  }
  if (name || email || phone) {
    await getPool().execute(
      "UPDATE ai_chat_sessions SET user_name = IF(user_name = '', ?, user_name), user_email = IF(user_email = '', ?, user_email), user_phone = IF(user_phone = '', ?, user_phone) WHERE id = ?",
      [name, email, phone, Number(row["id"])],
    );
    const lead = await queryOne("SELECT id FROM ai_leads WHERE session_key = ? LIMIT 1", [sessionKey]);
    if (!lead) {
      await getPool().execute(
        "INSERT INTO ai_leads (session_key, name, email, phone, fields, source) VALUES (?, ?, ?, ?, ?, 'chatbot')",
        [sessionKey, name, email, phone, meta],
      );
    }
  }
  return { id: Number(row["id"]), status: String(row["status"] ?? "open") };
}

async function addSessionMessage(
  sessionId: number,
  sender: "user" | "ai" | "agent",
  content: string,
): Promise<void> {
  await getPool().execute(
    "INSERT INTO ai_chat_messages (session_id, sender, content) VALUES (?, ?, ?)",
    [sessionId, sender, content.slice(0, 8000)],
  );
  await getPool().execute("UPDATE ai_chat_sessions SET last_message_at = NOW() WHERE id = ?", [
    sessionId,
  ]);
}

async function listSessionMessages(sessionId: number) {
  const rows = await query(
    "SELECT id, sender, content, created_at FROM ai_chat_messages WHERE session_id = ? ORDER BY id ASC LIMIT 500",
    [sessionId],
  );
  return rows.map((m) => ({
    id: Number(m["id"]),
    sender: String(m["sender"] ?? "ai"),
    content: String(m["content"] ?? ""),
    createdAt: String(m["created_at"] ?? ""),
  }));
}

async function loadAiSetting(): Promise<Record<string, unknown>> {
  try {
    const rows = await query("SELECT `value` FROM settings WHERE `key` = 'chat.ai' LIMIT 1");
    if (rows[0]) {
      const parsed = JSON.parse(String(rows[0]["value"]));
      if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
    }
  } catch {
    /* ignore */
  }
  return {};
}

function fallbackReply(
  messages: ChatMessage[],
  knowledge: { products: Product[]; settings: Record<string, unknown> },
): string {
  const last = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const lc = last.trim().toLowerCase();
  const contact = knowledge.settings["store.contact"] as
    | { phone?: string; email?: string }
    | undefined;
  const phone = contact?.phone || "(888) 564-6907";
  const email = contact?.email || "support@o2go.com";
  if (
    last.trim() === "" ||
    /^(hi|hello|hey|hiya|namaste|good (morning|afternoon|evening))\b/.test(lc)
  )
    return "Hello! I'm the O2 Go assistant. I can help with oxygen concentrators, pricing, prescriptions, shipping and orders. What would you like to know?";
  if (/\b(order|track|tracking|status)\b/.test(lc))
    return "You can track your order any time on the Order Status page: /order-status — just enter your O2G order number and the email used at checkout.";
  if (/prescri|\brx\b|doctor|prescription/.test(lc))
    return "Oxygen concentrators are prescription (Rx) medical devices. You can place your order first and upload your prescription at checkout (PDF, JPG or PNG) or choose to send it later. Our team usually verifies prescriptions within 1–2 business days.";
  if (/ship|deliver|how long|arriv/.test(lc))
    return "Standard shipping is free and typically takes 3–5 business days after prescription verification. Expedited delivery is available at checkout. Orders ship within 1–2 business days after Rx approval.";
  if (/contact|phone|call|email|hours|support|human|agent/.test(lc))
    return `You can reach our support team at ${phone} or ${email}.`;
  if (/return|refund|warranty/.test(lc))
    return `For returns, refunds or warranty claims, contact our support team at ${phone} or ${email} and we'll help you start the process.`;
  if (/compare|difference|best|recommend|which/.test(lc))
    return "I can help you compare by weight, flow settings and battery life. Our models range from the 2.8 lb Inogen Rove 4 to the 5 lb OxyGo NEXT NG (6 settings). You can also compare side by side on /compare.";
  let best: Product | null = null;
  let bestScore = 0;
  for (const p of knowledge.products) {
    const hay = `${p.name} ${p.slug} ${p.brand}`.toLowerCase();
    let score = 0;
    for (const tok of lc.split(/[^a-z0-9]+/)) {
      if (tok.length >= 3 && hay.includes(tok)) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  if (best && bestScore >= 1) {
    return `${best.name}: $${best.price.toFixed(2)}, ${best.weight} lb, ${best.settings} settings, ${best.battery}, ${best.warranty} warranty. ${best.short}`;
  }
  return `I'm not fully sure about that. Our team can help — call ${phone} or email ${email}, or ask me about a specific product, pricing, prescriptions or shipping.`;
}

async function callConfiguredModel(
  models: AiModel[],
  activeId: string,
  messages: ChatMessage[],
  system: string,
  fallbackEnabled = true,
): Promise<string | null> {
  const ordered = fallbackEnabled
    ? [...models.filter((m) => m.id === activeId), ...models.filter((m) => m.id !== activeId)]
    : models.filter((m) => m.id === activeId);
  for (const m of ordered) {
    const key = (m.apiKey ?? "").trim();
    if (!key) continue;
    if ((m.protocol ?? "openai") !== "openai") continue;
    let base = (m.baseUrl ?? "https://api.groq.com/openai/v1").replace(/\/+$/, "");
    if (!base.includes("/chat/completions")) {
      base = base.endsWith("/v1") ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
    }
    const cap = Math.min(Math.max(m.maxOutput ?? 512, 1), 1024);
    try {
      const res = await fetch(base, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({
          model: m.model ?? "",
          temperature: 0.3,
          max_tokens: cap,
          messages: [{ role: "system", content: system }, ...messages],
        }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = data.choices?.[0]?.message?.content?.trim() ?? "";
      if (text) return text;
    } catch {
      /* try next model */
    }
  }
  return null;
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      GET: async () => {
        const cfg = await loadAiSetting();
        const quick = Array.isArray(cfg["quickReplies"]) ? cfg["quickReplies"] : [];
        const general = (cfg["general"] ?? {}) as { brandName?: string; widgetGreeting?: string };
        const intakeCfg = (cfg["intake"] ?? {}) as {
          enabled?: boolean;
          skippable?: boolean;
          fields?: { id: string; label: string; key: string; type: string; required?: boolean; enabled?: boolean }[];
        };
        return jsonResponse({
          ok: true,
          quickReplies: quick.filter((q): q is string => typeof q === "string"),
          brandName: general.brandName ?? "O2 Go",
          greeting: general.widgetGreeting ?? "",
          intake: {
            enabled: Boolean(intakeCfg.enabled),
            skippable: intakeCfg.skippable !== false,
            fields: (intakeCfg.fields ?? []).filter((f) => f.enabled !== false),
          },
          permissions: cfg["permissions"] ?? {},
        });
      },
      POST: async ({ request }) => {
        let raw: unknown = {};
        try {
          raw = await request.json();
        } catch {
          raw = {};
        }
        const input = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
        const rawMessages = Array.isArray(input["messages"]) ? input["messages"] : [];
        const messages: ChatMessage[] = [];
        for (const m of rawMessages) {
          if (!m || typeof m !== "object") continue;
          const rec = m as Record<string, unknown>;
          const role = rec["role"] === "assistant" ? "assistant" : "user";
          const content = String(rec["content"] ?? "")
            .trim()
            .slice(0, 2000);
          if (content) messages.push({ role, content });
        }
        const trimmed = messages.slice(-12);
        if (!trimmed.some((m) => m.role === "user")) {
          return jsonResponse(
            { error: "Please send a message.", message: "Please send a message." },
            400,
          );
        }
        const sessionKey =
          String(input["sessionId"] ?? "")
            .trim()
            .slice(0, 64) ||
          `s-${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
        const intakeObj = (input["intake"] ?? {}) as Record<string, unknown>;
        const session = await ensureSession(sessionKey, intakeObj);
        const lastUser = trimmed.filter((m) => m.role === "user").slice(-1)[0]?.content ?? "";
        await addSessionMessage(session.id, "user", lastUser);

        if (session.status === "agent") {
          return jsonResponse({
            ok: true,
            reply: "",
            provider: "agent",
            handoff: false,
            status: "agent",
            messages: await listSessionMessages(session.id),
          });
        }
        if (
          /\b(human|agent|real person|representative|live person|talk to someone|connect me|transfer me|support agent|speak to someone)\b/i.test(
            lastUser,
          )
        ) {
          await getPool().execute(
            "UPDATE ai_chat_sessions SET status = 'handoff_requested' WHERE id = ?",
            [session.id],
          );
          const handoffReply =
            "I'm connecting you to a human support agent now. Please stay on this chat — an agent will join shortly. If you need urgent medical help, call 911 immediately.";
          await addSessionMessage(session.id, "ai", handoffReply);
          return jsonResponse({
            ok: true,
            reply: handoffReply,
            provider: "handoff",
            handoff: true,
            status: "handoff_requested",
            messages: await listSessionMessages(session.id),
          });
        }

        const knowledge = await loadKnowledge();
        const productLines = knowledge.products
          .map(
            (p) =>
              `- ${p.name} [${p.slug}] — $${p.price.toFixed(2)}, ${p.weight} lb, settings ${p.settings}, battery ${p.battery}, ${p.warranty} warranty. ${p.short}`,
          )
          .join("\n");
        const faqLines = knowledge.faqs.map((f) => `- Q: ${f.q} A: ${f.a}`).join("\n");
        const aiCfg = await loadAiSetting();
        const persona = String(aiCfg["persona"] ?? "");
        const rules = Array.isArray(aiCfg["rules"]) ? (aiCfg["rules"] as unknown[]) : [];
        const general = (aiCfg["general"] ?? {}) as { brandName?: string; officeHours?: string };
        const intakeInfo = (input["intake"] ?? {}) as Record<string, unknown>;
        const intakeLine = Object.entries(intakeInfo)
          .filter(([, v]) => typeof v === "string" && v.trim() !== "")
          .map(([k, v]) => `${k}: ${String(v).slice(0, 200)}`)
          .join("; ");
        const system = [
          persona ||
            "You are O2 Go's helpful, concise customer-support assistant for o2gohub.com.",
          ...rules.map((r) => `Rule: ${String(r)}`),
          `Company: ${general.brandName ?? "O2 Go"}. Office hours: ${general.officeHours ?? "not configured"}.`,
          "Catalog (verified):\n" + productLines,
          faqLines ? "FAQs (verified):\n" + faqLines : "",
          intakeLine ? `Customer details provided at chat start: ${intakeLine}` : "",
        ]
          .filter(Boolean)
          .join("\n\n");

        const models = Array.isArray(aiCfg["models"]) ? (aiCfg["models"] as AiModel[]) : [];
        const activeId = String(aiCfg["activeModelId"] ?? "");
        const fallbackEnabled = aiCfg["fallbackEnabled"] !== false;
        const configured = await callConfiguredModel(
          models,
          activeId,
          trimmed,
          system,
          fallbackEnabled,
        );
        if (configured) {
          await addSessionMessage(session.id, "ai", configured);
          return jsonResponse({
            ok: true,
            reply: configured,
            provider: "ai",
            handoff: false,
            status: session.status,
            messages: await listSessionMessages(session.id),
          });
        }

        const fallbackText = fallbackReply(trimmed, knowledge);
        await addSessionMessage(session.id, "ai", fallbackText);
        return jsonResponse({
          ok: true,
          reply: fallbackText,
          provider: "fallback",
          handoff: false,
          status: session.status,
          messages: await listSessionMessages(session.id),
          quickReplies: Array.isArray(aiCfg["quickReplies"]) ? aiCfg["quickReplies"] : [],
        });
      },
    },
  },
});
