import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Camera,
  MapPin,
  Mic,
  MonitorUp,
  Plus,
  Trash2,
} from "lucide-react";

import { AdminPage } from "@/components/admin/AdminPage";
import { Toast, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";

export const Route = createFileRoute("/admin/ai")({
  component: AdminAiChat,
});

type Protocol = "openai" | "openai_responses" | "anthropic";
type FieldType = "text" | "email" | "tel" | "number" | "textarea";

type AiModel = {
  id: string;
  name: string;
  protocol: Protocol;
  baseUrl: string;
  apiKey: string;
  model: string;
  contextWindow: number;
  maxOutput: number;
  thinkingEffort: string;
  imageInput: boolean;
};

type IntakeField = {
  id: string;
  label: string;
  key: string;
  type: FieldType;
  required: boolean;
  enabled: boolean;
};

type KnowledgeDoc = { id: string; name: string; text: string };
type QuestionNode = { id: string; text: string; parentId: string | null };

type AiConfig = {
  activeModelId: string;
  fallbackEnabled: boolean;
  persona: string;
  rules: string[];
  quickReplies: string[];
  general: {
    brandName?: string;
    widgetGreeting?: string;
    officeHours?: string;
    autoHandoff?: boolean;
  };
  intake: { enabled: boolean; skippable: boolean; fields: IntakeField[] };
  permissions: {
    location: boolean;
    camera: boolean;
    microphone: boolean;
    screen: boolean;
  };
  knowledge: KnowledgeDoc[];
  questions: QuestionNode[];
  models: AiModel[];
};

const PROTOCOLS: { value: Protocol; label: string }[] = [
  { value: "openai", label: "openai (Chat Completions)" },
  { value: "openai_responses", label: "openai_responses (Responses)" },
  { value: "anthropic", label: "anthropic" },
];

const THINKING_EFFORTS = [
  { value: "default", label: "Default (low)" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const FIELD_TYPES: FieldType[] = ["text", "email", "tel", "number", "textarea"];

const TABS: { id: string; label: string }[] = [
  { id: "general", label: "General" },
  { id: "persona", label: "Persona & rules" },
  { id: "models", label: "AI models" },
  { id: "intake", label: "Intake form" },
  { id: "questions", label: "Predefined questions" },
  { id: "knowledge", label: "Knowledge base" },
  { id: "permissions", label: "Permissions" },
  { id: "chats", label: "Live chats" },
  { id: "leads", label: "AI leads" },
];

type LiveChatRow = {
  id: number;
  sessionKey: string;
  name: string;
  email: string;
  phone: string;
  status: string;
  lastMessage: string;
  messageCount: number;
  lastMessageAt: string | null;
};

type ChatDetail = {
  id: number;
  name: string;
  email: string;
  phone: string;
  status: string;
  assignedAgent: string | null;
  messages: { id: number; sender: string; content: string; createdAt: string }[];
};

type AiLeadRow = {
  id: number;
  name: string;
  email: string;
  phone: string;
  fields: Record<string, string> | null;
  createdAt: string;
};

const labelClass = "block text-xs font-bold uppercase tracking-wider text-muted-foreground";
const fieldClass =
  "mt-1 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";
const monoFieldClass = `${fieldClass} font-mono text-xs`;
const areaClass =
  "mt-1 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

const EMPTY_MODEL: AiModel = {
  id: "",
  name: "",
  protocol: "openai",
  baseUrl: "",
  apiKey: "",
  model: "",
  contextWindow: 200000,
  maxOutput: 32768,
  thinkingEffort: "default",
  imageInput: false,
};

function newId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        checked ? "bg-primary" : "bg-muted"
      }`}
    >
      <span
        className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${
          checked ? "left-[22px]" : "left-0.5"
        }`}
      />
    </button>
  );
}

function AdminAiChat() {
  const [config, setConfig] = useState<AiConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState(() => {
    try {
      const t = new URLSearchParams(window.location.search).get("tab");
      return t && TABS.some((x) => x.id === t) ? t : "general";
    } catch {
      return "general";
    }
  });
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, string>>({});
  const [fetchedModels, setFetchedModels] = useState<
    Record<string, { id: string; name: string }[]>
  >({});
  const [modelFilters, setModelFilters] = useState<Record<string, string>>({});
  const [fetchingId, setFetchingId] = useState<string | null>(null);
  const [fetchErrors, setFetchErrors] = useState<Record<string, string>>({});
  const [liveChats, setLiveChats] = useState<LiveChatRow[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<number | null>(null);
  const [chatDetail, setChatDetail] = useState<ChatDetail | null>(null);
  const [agentDraft, setAgentDraft] = useState("");
  const [aiLeads, setAiLeads] = useState<AiLeadRow[]>([]);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch<{ config: AiConfig }>("/api/admin/ai");
      setConfig(res.config);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not load AI settings.", "error");
    } finally {
      setLoading(false);
    }
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  const update = (patch: Partial<AiConfig>) => {
    setConfig((current) => (current ? { ...current, ...patch } : current));
  };

  const updateModel = (id: string, patch: Partial<AiModel>) => {
    setConfig((current) =>
      current
        ? { ...current, models: current.models.map((m) => (m.id === id ? { ...m, ...patch } : m)) }
        : current,
    );
  };

  const addModel = () => {
    const id = newId("m");
    setConfig((current) =>
      current
        ? {
            ...current,
            models: [
              ...current.models,
              {
                ...EMPTY_MODEL,
                id,
                name: "New model",
                baseUrl: "https://api.example.com",
              },
            ],
            activeModelId: current.activeModelId || id,
          }
        : current,
    );
  };

  const removeModel = (id: string) => {
    setConfig((current) => {
      if (!current) return current;
      const models = current.models.filter((m) => m.id !== id);
      const activeModelId =
        current.activeModelId === id ? (models[0]?.id ?? "") : current.activeModelId;
      return { ...current, models, activeModelId };
    });
  };

  const fetchModels = async (model: AiModel) => {
    setFetchingId(model.id);
    setFetchErrors((prev) => ({ ...prev, [model.id]: "" }));
    try {
      const res = await adminFetch<{ models: { id: string; name: string }[] }>(
        "/api/admin/ai/models",
        { method: "POST", body: { model } },
      );
      setFetchedModels((prev) => ({ ...prev, [model.id]: res.models }));
      if (res.models.length === 0) {
        setFetchErrors((prev) => ({ ...prev, [model.id]: "No models were returned." }));
      }
    } catch (err) {
      setFetchErrors((prev) => ({
        ...prev,
        [model.id]: err instanceof AdminApiError ? err.message : "Could not fetch models.",
      }));
    } finally {
      setFetchingId(null);
    }
  };

  const testModel = async (model: AiModel) => {
    setTestingId(model.id);
    setTestResults((prev) => ({ ...prev, [model.id]: "Testing…" }));
    try {
      const res = await adminFetch<{ reply: string }>("/api/admin/ai/test", {
        method: "POST",
        body: { model },
      });
      setTestResults((prev) => ({ ...prev, [model.id]: `OK — ${res.reply}` }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [model.id]: err instanceof AdminApiError ? err.message : "Test failed",
      }));
    } finally {
      setTestingId(null);
    }
  };

  const loadChats = useCallback(async () => {
    try {
      const res = await adminFetch<{ chats: LiveChatRow[] }>("/api/admin/ai-chats");
      setLiveChats(res.chats);
    } catch {
      /* ignore transient errors while polling */
    }
  }, []);

  const loadChatDetail = useCallback(async (id: number) => {
    try {
      const res = await adminFetch<{ chat: ChatDetail }>(`/api/admin/ai-chats/${id}`);
      setChatDetail(res.chat);
    } catch {
      /* ignore */
    }
  }, []);

  const loadLeads = useCallback(async () => {
    try {
      const res = await adminFetch<{ leads: AiLeadRow[] }>("/api/admin/ai-leads");
      setAiLeads(res.leads);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (tab === "chats") {
      void loadChats();
      const timer = window.setInterval(() => {
        void loadChats();
        if (selectedChatId != null) void loadChatDetail(selectedChatId);
      }, 4000);
      return () => window.clearInterval(timer);
    }
    if (tab === "leads") void loadLeads();
    return undefined;
  }, [tab, selectedChatId, loadChats, loadChatDetail, loadLeads]);

  const sendAgentMessage = async () => {
    if (!chatDetail || agentDraft.trim() === "") return;
    try {
      await adminFetch(`/api/admin/ai-chats/${chatDetail.id}`, {
        method: "POST",
        body: { action: "message", content: agentDraft.trim() },
      });
      setAgentDraft("");
      await loadChatDetail(chatDetail.id);
      await loadChats();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not send message.", "error");
    }
  };

  const chatAction = async (id: number, action: string) => {
    try {
      await adminFetch(`/api/admin/ai-chats/${id}`, { method: "POST", body: { action } });
      await loadChatDetail(id);
      await loadChats();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Action failed.", "error");
    }
  };

  const save = async () => {
    if (!config) return;
    setSaving(true);
    try {
      const res = await adminFetch<{ config: AiConfig }>("/api/admin/ai", {
        method: "POST",
        body: { config },
      });
      setConfig(res.config);
      show("AI chatbot settings saved");
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save AI settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  const updateField = (id: string, patch: Partial<IntakeField>) => {
    setConfig((current) =>
      current
        ? {
            ...current,
            intake: {
              ...current.intake,
              fields: current.intake.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)),
            },
          }
        : current,
    );
  };

  return (
    <AdminPage title="AI Chatbot" active="ai">
      <Toast message={message} tone={tone} />

      {loading || !config ? (
        <p className="rounded-2xl border border-border bg-white p-6 text-sm text-muted-foreground">
          {loading ? "Loading AI chatbot settings…" : "No AI settings available."}
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              Complete configuration for the storefront AI chatbot: persona, AI models, intake form,
              knowledge base and permissions.
            </p>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save AI chatbot settings"}
            </button>
          </div>

          <div className="flex flex-wrap gap-1 rounded-xl border border-border bg-white p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                  tab === t.id
                    ? "bg-primary text-primary-foreground"
                    : "text-navy hover:bg-canvas"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "general" && (
            <section className="rounded-2xl border border-border bg-white shadow-sm">
              <div className="border-b border-border px-4 py-3">
                <h2 className="font-bold text-navy">General</h2>
                <p className="text-xs text-muted-foreground">
                  Workspace details shown in the widget.
                </p>
              </div>
              <div className="grid gap-3 p-4 sm:grid-cols-2">
                <label className={labelClass}>
                  Brand name
                  <input
                    value={config.general.brandName ?? ""}
                    onChange={(e) =>
                      update({ general: { ...config.general, brandName: e.target.value } })
                    }
                    className={fieldClass}
                  />
                </label>
                <label className={labelClass}>
                  Office hours
                  <input
                    value={config.general.officeHours ?? ""}
                    onChange={(e) =>
                      update({ general: { ...config.general, officeHours: e.target.value } })
                    }
                    className={fieldClass}
                  />
                </label>
                <label className={`${labelClass} sm:col-span-2`}>
                  Widget greeting
                  <textarea
                    value={config.general.widgetGreeting ?? ""}
                    onChange={(e) =>
                      update({ general: { ...config.general, widgetGreeting: e.target.value } })
                    }
                    rows={2}
                    className={areaClass}
                  />
                </label>
                <label className={`${labelClass} sm:col-span-2`}>
                  Quick replies (one per line)
                  <textarea
                    value={config.quickReplies.join("\n")}
                    onChange={(e) =>
                      update({
                        quickReplies: e.target.value
                          .split("\n")
                          .map((r) => r.trim())
                          .filter(Boolean),
                      })
                    }
                    rows={3}
                    className={areaClass}
                  />
                </label>
                <div className="flex items-center justify-between rounded-xl border border-border bg-canvas/40 p-3 sm:col-span-2">
                  <div>
                    <p className="text-sm font-semibold text-navy">Automatic handoff</p>
                    <p className="text-xs text-muted-foreground">
                      Escalate to a human when AI confidence is low or the customer asks.
                    </p>
                  </div>
                  <Toggle
                    checked={Boolean(config.general.autoHandoff)}
                    onChange={(v) => update({ general: { ...config.general, autoHandoff: v } })}
                    label="Automatic handoff"
                  />
                </div>
              </div>
            </section>
          )}

          {tab === "persona" && (
            <section className="rounded-2xl border border-border bg-white shadow-sm">
              <div className="border-b border-border px-4 py-3">
                <h2 className="font-bold text-navy">Persona &amp; rules</h2>
                <p className="text-xs text-muted-foreground">
                  System prompt and rules that shape every AI reply.
                </p>
              </div>
              <div className="grid gap-3 p-4">
                <label className={labelClass}>
                  System prompt / persona
                  <textarea
                    value={config.persona}
                    onChange={(e) => update({ persona: e.target.value })}
                    rows={8}
                    className={`${areaClass} font-mono text-xs leading-relaxed`}
                  />
                </label>
                <div>
                  <p className={labelClass}>Rules &amp; special instructions</p>
                  <div className="mt-2 space-y-2">
                    {config.rules.map((rule, i) => (
                      <div
                        key={`${i}-${rule}`}
                        className="flex items-start gap-2 rounded-lg border border-border bg-canvas/40 p-2.5"
                      >
                        <span className="text-xs font-semibold text-primary">{i + 1}.</span>
                        <p className="flex-1 text-sm text-navy">{rule}</p>
                        <button
                          type="button"
                          aria-label="Remove rule"
                          onClick={() =>
                            update({ rules: config.rules.filter((_, idx) => idx !== i) })
                          }
                          className="text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <form
                    className="mt-2 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const input = (e.currentTarget.elements.namedItem("newrule") as HTMLInputElement)
                        .value;
                      if (!input.trim()) return;
                      update({ rules: [...config.rules, input.trim()] });
                      (e.currentTarget.elements.namedItem("newrule") as HTMLInputElement).value = "";
                    }}
                  >
                    <input
                      name="newrule"
                      placeholder="Add a rule…"
                      aria-label="New rule"
                      className={fieldClass}
                    />
                    <button
                      type="submit"
                      className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-border px-3 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
                    >
                      <Plus className="size-4" /> Add
                    </button>
                  </form>
                </div>
              </div>
            </section>
          )}

          {tab === "models" && (
            <section className="rounded-2xl border border-border bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                <div>
                  <h2 className="font-bold text-navy">AI models</h2>
                  <p className="text-xs text-muted-foreground">
                    Multiple providers supported. The active model is used first; kept keys fall back
                    automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addModel}
                  className="inline-flex items-center gap-1 rounded-full border border-navy/40 px-3 py-1.5 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
                >
                  <Plus className="size-4" /> Add model
                </button>
              </div>
              <div className="border-b border-border px-4 py-3">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-canvas/40 p-3">
                  <div>
                    <p className="text-sm font-semibold text-navy">API fallback</p>
                    <p className="text-xs text-muted-foreground">
                      If the active model fails, automatically try the other configured models that
                      have an API key.
                    </p>
                  </div>
                  <Toggle
                    checked={config.fallbackEnabled !== false}
                    onChange={(v) => update({ fallbackEnabled: v })}
                    label="API fallback"
                  />
                </div>
              </div>
              <div className="space-y-4 p-4">
                {config.models.map((model) => {
                  const isActive = config.activeModelId === model.id;
                  return (
                    <div
                      key={model.id}
                      className={`rounded-2xl border p-4 ${
                        isActive ? "border-primary bg-primary/5" : "border-border"
                      }`}
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-sm font-semibold text-navy">
                          <input
                            type="radio"
                            name="active-model"
                            checked={isActive}
                            onChange={() => update({ activeModelId: model.id })}
                            className="size-4"
                          />
                          {isActive ? "Active model" : "Use this model"}
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void testModel(model)}
                            disabled={testingId === model.id}
                            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary disabled:opacity-50"
                          >
                            {testingId === model.id ? "Testing…" : "Test"}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeModel(model.id)}
                            disabled={config.models.length <= 1}
                            aria-label="Remove model"
                            className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1.5 text-xs font-semibold text-red-600 hover:border-red-400 disabled:opacity-40"
                          >
                            <Trash2 className="size-3.5" /> Remove
                          </button>
                        </div>
                      </div>

                      {testResults[model.id] && (
                        <p className="mb-3 rounded-lg bg-canvas px-3 py-2 text-xs font-medium text-navy">
                          {testResults[model.id]}
                        </p>
                      )}

                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className={labelClass}>
                          Name
                          <input
                            value={model.name}
                            onChange={(e) => updateModel(model.id, { name: e.target.value })}
                            className={fieldClass}
                          />
                        </label>
                        <label className={labelClass}>
                          Protocol
                          <select
                            value={model.protocol}
                            onChange={(e) =>
                              updateModel(model.id, { protocol: e.target.value as Protocol })
                            }
                            className={monoFieldClass}
                          >
                            {PROTOCOLS.map((p) => (
                              <option key={p.value} value={p.value}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className={`${labelClass} sm:col-span-2`}>
                          Base URL
                          <input
                            value={model.baseUrl}
                            onChange={(e) => updateModel(model.id, { baseUrl: e.target.value })}
                            placeholder="https://api.example.com"
                            className={monoFieldClass}
                          />
                        </label>
                        <label className={labelClass}>
                          API Key
                          <input
                            value={model.apiKey}
                            onChange={(e) => updateModel(model.id, { apiKey: e.target.value })}
                            placeholder="sk-…"
                            type="password"
                            autoComplete="off"
                            className={monoFieldClass}
                          />
                        </label>
                        <div className={labelClass}>
                          Model
                          <div className="mt-1 flex gap-2">
                            <input
                              value={model.model}
                              onChange={(e) => updateModel(model.id, { model: e.target.value })}
                              placeholder="model id"
                              className={`${monoFieldClass} mt-0 min-w-0 flex-1`}
                            />
                            <button
                              type="button"
                              onClick={() => void fetchModels(model)}
                              disabled={fetchingId === model.id}
                              className="h-10 shrink-0 rounded-xl border border-border px-3 text-xs font-semibold text-navy hover:border-primary hover:text-primary disabled:opacity-50"
                            >
                              {fetchingId === model.id ? "Fetching…" : "Fetch models"}
                            </button>
                          </div>
                        </div>
                        {(fetchErrors[model.id] ||
                          (fetchedModels[model.id]?.length ?? 0) > 0) && (
                          <div className="sm:col-span-2">
                            {fetchErrors[model.id] && (
                              <p className="mb-2 text-xs font-medium text-red-600">
                                {fetchErrors[model.id]}
                              </p>
                            )}
                            {(fetchedModels[model.id]?.length ?? 0) > 0 && (
                              <>
                                <input
                                  value={modelFilters[model.id] ?? ""}
                                  onChange={(e) =>
                                    setModelFilters((prev) => ({
                                      ...prev,
                                      [model.id]: e.target.value,
                                    }))
                                  }
                                  placeholder={`Filter ${fetchedModels[model.id]?.length ?? 0} models…`}
                                  className={fieldClass}
                                />
                                <select
                                  value={model.model}
                                  onChange={(e) =>
                                    updateModel(model.id, { model: e.target.value })
                                  }
                                  className={`${monoFieldClass} mt-2`}
                                >
                                  <option value="">Select a model…</option>
                                  {(fetchedModels[model.id] ?? [])
                                    .filter((m) => {
                                      const q = (modelFilters[model.id] ?? "")
                                        .trim()
                                        .toLowerCase();
                                      return !q || m.id.toLowerCase().includes(q);
                                    })
                                    .map((m) => (
                                      <option key={m.id} value={m.id}>
                                        {m.id}
                                      </option>
                                    ))}
                                </select>
                              </>
                            )}
                          </div>
                        )}
                        <label className={labelClass}>
                          Context window (tokens)
                          <input
                            type="number"
                            value={model.contextWindow || ""}
                            onChange={(e) =>
                              updateModel(model.id, {
                                contextWindow: Number(e.target.value) || 0,
                              })
                            }
                            placeholder="200000 (default)"
                            className={monoFieldClass}
                          />
                        </label>
                        <label className={labelClass}>
                          Max output (tokens)
                          <input
                            type="number"
                            value={model.maxOutput || ""}
                            onChange={(e) =>
                              updateModel(model.id, { maxOutput: Number(e.target.value) || 0 })
                            }
                            placeholder="32768 (default)"
                            className={monoFieldClass}
                          />
                        </label>
                        <label className={labelClass}>
                          Thinking effort
                          <select
                            value={model.thinkingEffort}
                            onChange={(e) =>
                              updateModel(model.id, { thinkingEffort: e.target.value })
                            }
                            className={fieldClass}
                          >
                            {THINKING_EFFORTS.map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className={labelClass}>
                          Image input
                          <div className="mt-2 flex items-center gap-2">
                            <Toggle
                              checked={model.imageInput}
                              onChange={(v) => updateModel(model.id, { imageInput: v })}
                              label="Image input"
                            />
                            <span className="text-xs font-medium text-muted-foreground">
                              {model.imageInput ? "Supported" : "Not supported"}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {tab === "intake" && (
            <section className="rounded-2xl border border-border bg-white shadow-sm">
              <div className="border-b border-border px-4 py-3">
                <h2 className="font-bold text-navy">Pre-chat intake form</h2>
                <p className="text-xs text-muted-foreground">
                  Ask the visitor for their details before the chat starts.
                </p>
              </div>
              <div className="space-y-3 p-4">
                <div className="flex flex-wrap gap-4">
                  <div className="flex items-center gap-2 rounded-xl border border-border bg-canvas/40 px-3 py-2">
                    <span className="text-sm font-semibold text-navy">Show intake form</span>
                    <Toggle
                      checked={config.intake.enabled}
                      onChange={(v) =>
                        update({ intake: { ...config.intake, enabled: v } })
                      }
                      label="Show intake form"
                    />
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-border bg-canvas/40 px-3 py-2">
                    <span className="text-sm font-semibold text-navy">Skippable</span>
                    <Toggle
                      checked={config.intake.skippable}
                      onChange={(v) =>
                        update({ intake: { ...config.intake, skippable: v } })
                      }
                      label="Skippable"
                    />
                  </div>
                </div>

                {config.intake.fields.map((f) => (
                  <div
                    key={f.id}
                    className="grid gap-3 rounded-xl border border-border p-3 md:grid-cols-[2fr_1.5fr_140px_auto]"
                  >
                    <label className={labelClass}>
                      Label
                      <input
                        value={f.label}
                        onChange={(e) => updateField(f.id, { label: e.target.value })}
                        className={fieldClass}
                      />
                    </label>
                    <label className={labelClass}>
                      Field key
                      <input
                        value={f.key}
                        onChange={(e) => updateField(f.id, { key: e.target.value })}
                        className={monoFieldClass}
                      />
                    </label>
                    <label className={labelClass}>
                      Type
                      <select
                        value={f.type}
                        onChange={(e) =>
                          updateField(f.id, { type: e.target.value as FieldType })
                        }
                        className={fieldClass}
                      >
                        {FIELD_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex items-end gap-3 pb-1">
                      <div className="flex items-center gap-1.5">
                        <Toggle
                          checked={f.required}
                          onChange={(v) => updateField(f.id, { required: v })}
                          label={`${f.label} required`}
                        />
                        <span className="text-xs font-medium text-muted-foreground">Required</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Toggle
                          checked={f.enabled}
                          onChange={(v) => updateField(f.id, { enabled: v })}
                          label={`${f.label} shown`}
                        />
                        <span className="text-xs font-medium text-muted-foreground">Shown</span>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete ${f.label}`}
                        onClick={() =>
                          update({
                            intake: {
                              ...config.intake,
                              fields: config.intake.fields.filter((x) => x.id !== f.id),
                            },
                          })
                        }
                        className="text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    update({
                      intake: {
                        ...config.intake,
                        fields: [
                          ...config.intake.fields,
                          {
                            id: newId("f"),
                            label: "New field",
                            key: `field_${config.intake.fields.length + 1}`,
                            type: "text",
                            required: false,
                            enabled: true,
                          },
                        ],
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-navy/40 px-3 py-1.5 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
                >
                  <Plus className="size-4" /> Add field
                </button>
              </div>
            </section>
          )}

          {tab === "questions" && (
            <section className="rounded-2xl border border-border bg-white shadow-sm">
              <div className="border-b border-border px-4 py-3">
                <h2 className="font-bold text-navy">Predefined questions</h2>
                <p className="text-xs text-muted-foreground">
                  Suggested questions a customer can tap to start a conversation.
                </p>
              </div>
              <div className="space-y-3 p-4">
                {config.questions.map((q) => (
                  <div
                    key={q.id}
                    className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_220px_auto]"
                  >
                    <label className={labelClass}>
                      Question text
                      <input
                        value={q.text}
                        onChange={(e) =>
                          update({
                            questions: config.questions.map((x) =>
                              x.id === q.id ? { ...x, text: e.target.value } : x,
                            ),
                          })
                        }
                        className={fieldClass}
                      />
                    </label>
                    <label className={labelClass}>
                      Follows (parent)
                      <select
                        value={q.parentId ?? ""}
                        onChange={(e) =>
                          update({
                            questions: config.questions.map((x) =>
                              x.id === q.id ? { ...x, parentId: e.target.value || null } : x,
                            ),
                          })
                        }
                        className={fieldClass}
                      >
                        <option value="">Top level</option>
                        {config.questions
                          .filter((x) => x.id !== q.id)
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.text}
                            </option>
                          ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      aria-label="Delete question"
                      onClick={() =>
                        update({
                          questions: config.questions.filter((x) => x.id !== q.id),
                        })
                      }
                      className="self-end pb-2 text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    update({
                      questions: [
                        ...config.questions,
                        { id: newId("q"), text: "New question", parentId: null },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-navy/40 px-3 py-1.5 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
                >
                  <Plus className="size-4" /> Add question
                </button>
              </div>
            </section>
          )}

          {tab === "knowledge" && (
            <section className="rounded-2xl border border-border bg-white shadow-sm">
              <div className="border-b border-border px-4 py-3">
                <h2 className="font-bold text-navy">Knowledge base</h2>
                <p className="text-xs text-muted-foreground">
                  Extra company knowledge the assistant answers from. The live catalog and FAQs are
                  always included automatically.
                </p>
              </div>
              <div className="space-y-3 p-4">
                {config.knowledge.map((k) => (
                  <div key={k.id} className="rounded-xl border border-border p-3">
                    <div className="flex items-center gap-2">
                      <input
                        value={k.name}
                        onChange={(e) =>
                          update({
                            knowledge: config.knowledge.map((x) =>
                              x.id === k.id ? { ...x, name: e.target.value } : x,
                            ),
                          })
                        }
                        placeholder="Document name"
                        className={fieldClass}
                      />
                      <button
                        type="button"
                        aria-label="Delete document"
                        onClick={() =>
                          update({
                            knowledge: config.knowledge.filter((x) => x.id !== k.id),
                          })
                        }
                        className="text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    <textarea
                      value={k.text}
                      onChange={(e) =>
                        update({
                          knowledge: config.knowledge.map((x) =>
                            x.id === k.id ? { ...x, text: e.target.value } : x,
                          ),
                        })
                      }
                      rows={5}
                      placeholder="Paste the document text…"
                      className={areaClass}
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    update({
                      knowledge: [
                        ...config.knowledge,
                        { id: newId("k"), name: "New document", text: "" },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-navy/40 px-3 py-1.5 text-sm font-semibold text-navy hover:border-primary hover:text-primary"
                >
                  <Plus className="size-4" /> Add knowledge document
                </button>
              </div>
            </section>
          )}

          {tab === "permissions" && (
            <section className="rounded-2xl border border-border bg-white shadow-sm">
              <div className="border-b border-border px-4 py-3">
                <h2 className="font-bold text-navy">Permissions requested in the widget</h2>
                <p className="text-xs text-muted-foreground">
                  Only enabled permissions are requested from the customer in the widget.
                </p>
              </div>
              <div className="space-y-3 p-4">
                {(
                  [
                    { key: "location", label: "Location", icon: MapPin, help: "Used for delivery estimates and regional routing." },
                    { key: "camera", label: "Camera", icon: Camera, help: "Required before a customer can start a video call." },
                    { key: "microphone", label: "Microphone", icon: Mic, help: "Required before a customer can start a voice call." },
                    { key: "screen", label: "Screen sharing", icon: MonitorUp, help: "Lets agents see the customer's screen." },
                  ] as const
                ).map(({ key, label, icon: Icon, help }) => (
                  <div
                    key={key}
                    className="flex items-center gap-3 rounded-xl border border-border bg-canvas/40 p-3"
                  >
                    <span className="grid size-9 place-items-center rounded-md bg-sky text-primary">
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-navy">{label}</p>
                      <p className="text-xs text-muted-foreground">{help}</p>
                    </div>
                    <Toggle
                      checked={config.permissions[key]}
                      onChange={(v) =>
                        update({ permissions: { ...config.permissions, [key]: v } })
                      }
                      label={label}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {tab === "chats" && (
            <section className="rounded-2xl border border-border bg-white shadow-sm">
              <div className="border-b border-border px-4 py-3">
                <h2 className="font-bold text-navy">Live chats</h2>
                <p className="text-xs text-muted-foreground">
                  Customer conversations and handoff requests. Changes refresh automatically.
                </p>
              </div>
              <div className="grid gap-4 p-4 lg:grid-cols-[320px_1fr]">
                <div className="space-y-2">
                  {liveChats.length === 0 && (
                    <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
                      No conversations yet.
                    </p>
                  )}
                  {liveChats.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedChatId(c.id);
                        void loadChatDetail(c.id);
                      }}
                      className={`w-full rounded-xl border p-3 text-left ${
                        selectedChatId === c.id
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-primary/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-navy">
                          {c.name || c.email || c.sessionKey.slice(0, 12)}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            c.status === "handoff_requested"
                              ? "bg-amber-100 text-amber-800"
                              : c.status === "agent"
                                ? "bg-emerald-100 text-emerald-800"
                                : c.status === "closed"
                                  ? "bg-gray-100 text-gray-600"
                                  : "bg-sky text-primary"
                          }`}
                        >
                          {c.status === "handoff_requested"
                            ? "Needs agent"
                            : c.status}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {c.lastMessage || "No messages yet"}
                      </p>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {c.messageCount} messages
                      </p>
                    </button>
                  ))}
                </div>

                <div className="rounded-xl border border-border">
                  {chatDetail ? (
                    <div className="flex h-[540px] flex-col">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
                        <div>
                          <p className="text-sm font-bold text-navy">
                            {chatDetail.name || "Visitor"}
                            {chatDetail.email ? ` · ${chatDetail.email}` : ""}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Status: {chatDetail.status}
                            {chatDetail.assignedAgent ? ` · Agent: ${chatDetail.assignedAgent}` : ""}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          {chatDetail.status !== "agent" && (
                            <button
                              type="button"
                              onClick={() => void chatAction(chatDetail.id, "takeover")}
                              className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                            >
                              Take over
                            </button>
                          )}
                          {chatDetail.status !== "closed" ? (
                            <button
                              type="button"
                              onClick={() => void chatAction(chatDetail.id, "close")}
                              className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-red-600 hover:border-red-400"
                            >
                              Close
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void chatAction(chatDetail.id, "reopen")}
                              className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                            >
                              Reopen
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex-1 space-y-2 overflow-y-auto bg-canvas/40 p-3">
                        {chatDetail.messages.map((m) => (
                          <div
                            key={m.id}
                            className={`flex ${
                              m.sender === "user" ? "justify-end" : "justify-start"
                            }`}
                          >
                            <div
                              className={`max-w-[80%] whitespace-pre-line rounded-2xl px-3 py-2 text-sm ${
                                m.sender === "user"
                                  ? "bg-primary text-primary-foreground"
                                  : m.sender === "agent"
                                    ? "border border-emerald-300 bg-emerald-50 text-navy"
                                    : "border border-border bg-white text-navy"
                              }`}
                            >
                              <span className="mb-1 block text-[10px] font-bold uppercase opacity-60">
                                {m.sender}
                              </span>
                              {m.content}
                            </div>
                          </div>
                        ))}
                      </div>
                      <form
                        className="flex gap-2 border-t border-border p-3"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void sendAgentMessage();
                        }}
                      >
                        <input
                          value={agentDraft}
                          onChange={(e) => setAgentDraft(e.target.value)}
                          placeholder="Reply as support agent…"
                          className={fieldClass}
                        />
                        <button
                          type="submit"
                          className="h-10 shrink-0 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                        >
                          Send
                        </button>
                      </form>
                    </div>
                  ) : (
                    <p className="p-6 text-sm text-muted-foreground">
                      Select a conversation to view its full history and reply.
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}

          {tab === "leads" && (
            <section className="rounded-2xl border border-border bg-white shadow-sm">
              <div className="border-b border-border px-4 py-3">
                <h2 className="font-bold text-navy">AI leads</h2>
                <p className="text-xs text-muted-foreground">
                  Details customers shared in the chat intake form.
                </p>
              </div>
              <div className="overflow-x-auto p-4">
                {aiLeads.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No AI leads yet.</p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                        <th className="py-2 pr-3">Name</th>
                        <th className="py-2 pr-3">Email</th>
                        <th className="py-2 pr-3">Phone</th>
                        <th className="py-2 pr-3">Details</th>
                        <th className="py-2">Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {aiLeads.map((l) => (
                        <tr key={l.id} className="border-b border-border/60">
                          <td className="py-2 pr-3 font-semibold text-navy">{l.name || "—"}</td>
                          <td className="py-2 pr-3">{l.email || "—"}</td>
                          <td className="py-2 pr-3">{l.phone || "—"}</td>
                          <td className="py-2 pr-3 text-xs text-muted-foreground">
                            {l.fields ? JSON.stringify(l.fields).slice(0, 80) : "—"}
                          </td>
                          <td className="py-2 text-xs text-muted-foreground">
                            {l.createdAt?.slice(0, 16)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </AdminPage>
  );
}
