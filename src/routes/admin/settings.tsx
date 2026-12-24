import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";

import { AdminPage, areaClass, confirmAction } from "@/components/admin/AdminPage";
import { Toast, formatDate, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminSetting } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/settings")({
  component: AdminSettings,
});

const SETTING_LABELS: Record<string, string> = {
  "store.bank": "Bank transfer details (shown at checkout)",
  "store.contact": "Contact details (phone, email, hours)",
  "store.address": "Warehouse / mailing address",
  "store.hours": "Support hours",
  "checkout.shipping": "Shipping options and prices",
  "seo.defaults": "Default SEO title and description",
  "chat.ai": "AI chat assistant (provider, model, apiKey)",
  "paypal.webhook_id": "PayPal webhook id",
};

function pretty(value: unknown): string {
  if (typeof value === "string") return value;
  return JSON.stringify(value ?? null, null, 2);
}

function AdminSettings() {
  const [settings, setSettings] = useState<AdminSetting[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ settings: AdminSetting[] }>("/api/admin/settings");
      setSettings(res.settings);
      setDrafts(Object.fromEntries(res.settings.map((s) => [s.key, pretty(s.value)])));
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not load settings.", "error");
    }
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  const sorted = useMemo(
    () => [...settings].sort((a, b) => a.key.localeCompare(b.key)),
    [settings],
  );

  const save = async (setting: AdminSetting) => {
    const raw = drafts[setting.key] ?? "";
    let value: unknown = raw;
    if (raw.trim().startsWith("{") || raw.trim().startsWith("[")) {
      try {
        value = JSON.parse(raw);
      } catch {
        setErrors((current) => ({ ...current, [setting.key]: "Invalid JSON — fix the syntax to save." }));
        return;
      }
    }
    setErrors((current) => {
      const next = { ...current };
      delete next[setting.key];
      return next;
    });
    setBusy(setting.key);
    try {
      await adminFetch("/api/admin/settings", {
        method: "POST",
        body: { items: [{ key: setting.key, value }] },
      });
      show(`Saved ${setting.key}`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save setting.", "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <AdminPage title="Store settings" active="settings">
      <Toast message={message} tone={tone} />

      <p className="text-sm text-muted-foreground">
        These values drive the storefront: bank transfer instructions, contact details, shipping prices and SEO
        defaults. JSON values must stay valid JSON.
      </p>

      <div className="mt-4 space-y-4">
        {sorted.length === 0 && (
          <p className="rounded-2xl border border-border bg-white p-6 text-sm text-muted-foreground">
            No settings rows found in the database.
          </p>
        )}
        {sorted.map((setting) => {
          const label = SETTING_LABELS[setting.key] ?? setting.key;
          const dirty = (drafts[setting.key] ?? "") !== pretty(setting.value);
          return (
            <section key={setting.key} className="rounded-2xl border border-border bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                <div>
                  <h2 className="font-mono text-sm font-bold text-navy">{setting.key}</h2>
                  <p className="text-xs text-muted-foreground">{label}</p>
                </div>
                <p className="text-xs text-muted-foreground">
                  {setting.updatedAt ? `Updated ${formatDate(setting.updatedAt)}` : ""}
                </p>
              </div>
              <div className="p-4">
                <textarea
                  aria-label={`Value for ${setting.key}`}
                  value={drafts[setting.key] ?? ""}
                  onChange={(event) =>
                    setDrafts((current) => ({ ...current, [setting.key]: event.target.value }))
                  }
                  rows={Math.min(12, Math.max(3, (drafts[setting.key] ?? "").split("\n").length + 1))}
                  className={`${areaClass} font-mono text-xs`}
                />
                {errors[setting.key] && (
                  <p className="mt-1 text-xs font-semibold text-red-600">{errors[setting.key]}</p>
                )}
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={!dirty || busy === setting.key}
                    onClick={() =>
                      setDrafts((current) => ({ ...current, [setting.key]: pretty(setting.value) }))
                    }
                    className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-navy hover:border-primary hover:text-primary disabled:opacity-40"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    disabled={!dirty || busy === setting.key}
                    onClick={() => void save(setting)}
                    className="rounded-lg bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
                  >
                    {busy === setting.key ? "Saving…" : "Save"}
                  </button>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </AdminPage>
  );
}
