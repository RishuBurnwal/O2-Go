import { createFileRoute } from "@tanstack/react-router";

import { query, queryOne } from "@/lib/db.server";

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const Route = createFileRoute("/api/chat/session")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const sessionKey = (url.searchParams.get("sessionId") ?? "").trim();
        if (!sessionKey) {
          return jsonResponse({ error: "Missing session id.", message: "Missing session id." }, 400);
        }
        const session = await queryOne(
          "SELECT id, status, assigned_agent FROM ai_chat_sessions WHERE session_key = ? LIMIT 1",
          [sessionKey],
        );
        if (!session) {
          return jsonResponse({ ok: true, status: "open", assignedAgent: null, messages: [] });
        }
        const rows = await query(
          "SELECT id, sender, content, created_at FROM ai_chat_messages WHERE session_id = ? ORDER BY id ASC LIMIT 500",
          [Number(session["id"])],
        );
        return jsonResponse({
          ok: true,
          status: String(session["status"] ?? "open"),
          assignedAgent: session["assigned_agent"] ?? null,
          messages: rows.map((m) => ({
            id: Number(m["id"]),
            sender: String(m["sender"] ?? "ai"),
            content: String(m["content"] ?? ""),
            createdAt: String(m["created_at"] ?? ""),
          })),
        });
      },
    },
  },
});
