import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { useAdminAuth } from "@/components/admin/AdminAuth";
import { AdminShell, Toast, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminAccessory } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/accessories")({
  component: AdminAccessories,
});

const EMPTY_ACCESSORY: AdminAccessory = {
  id: "",
  name: "",
  price: 0,
  image: "",
  note: "",
  fits: [],
};

function AdminAccessories() {
  const { username, signOut } = useAdminAuth();
  const [accessories, setAccessories] = useState<AdminAccessory[]>([]);
  const [editing, setEditing] = useState<AdminAccessory | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ accessories: AdminAccessory[] }>("/api/admin/accessories");
      setAccessories(res.accessories);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not load accessories.", "error");
    }
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing({ ...EMPTY_ACCESSORY });
    setIsNew(true);
  };

  const openEdit = (accessory: AdminAccessory) => {
    setEditing({ ...accessory, fits: [...accessory.fits] });
    setIsNew(false);
  };

  const setField = <K extends keyof AdminAccessory>(key: K, value: AdminAccessory[K]) => {
    setEditing((current) => (current ? { ...current, [key]: value } : current));
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await adminFetch("/api/admin/accessories", { method: "POST", body: editing });
      show(isNew ? `Accessory ${editing.id} created` : `Accessory ${editing.id} saved`);
      setEditing(null);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save accessory.", "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (accessory: AdminAccessory) => {
    if (typeof window !== "undefined" && !window.confirm(`Delete accessory "${accessory.name}"?`)) return;
    try {
      await adminFetch("/api/admin/accessories", { method: "DELETE", body: { id: accessory.id } });
      show(`Accessory ${accessory.id} deleted`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete accessory.", "error");
    }
  };

  return (
    <AdminShell
      title="Accessories"
      active="accessories"
      username={username ?? "admin"}
      onSignOut={() => void signOut()}
    >
      <Toast message={message} tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {accessories.length} accessories stored in SQLite. Compatible product slugs stay editable per accessory.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Add accessory
        </button>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Accessory</th>
                <th className="px-4 py-2.5">Price</th>
                <th className="px-4 py-2.5">Fits</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {accessories.map((accessory) => (
                <tr key={accessory.id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={accessory.image}
                        alt=""
                        className="size-10 rounded-lg border border-border bg-canvas object-contain p-1"
                      />
                      <div>
                        <p className="font-semibold text-navy">{accessory.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">{accessory.id}</p>
                        <p className="max-w-xs truncate text-xs text-muted-foreground">{accessory.note}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-nums">${accessory.price.toFixed(2)}</td>
                  <td className="px-4 py-3">
                    <div className="flex max-w-xs flex-wrap gap-1">
                      {accessory.fits.map((slug) => (
                        <span key={slug} className="rounded-full bg-sky px-2 py-0.5 font-mono text-[11px] text-primary">
                          {slug}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(accessory)}
                        className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(accessory)}
                        className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isNew ? "Add accessory" : `Edit ${editing.name}`}
          className="fixed inset-0 z-40 grid place-items-center bg-navy/40 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setEditing(null);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-white p-5 shadow-xl animate-pop">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-navy">
                {isNew ? "Add accessory" : "Edit accessory"}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-navy"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid gap-3">
              <label className="text-sm font-semibold text-navy">
                ID
                <input
                  value={editing.id}
                  disabled={!isNew}
                  onChange={(event) => setField("id", event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal disabled:bg-canvas"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Name
                <input
                  value={editing.name}
                  onChange={(event) => setField("name", event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Price (USD)
                <input
                  type="number"
                  step="0.01"
                  value={editing.price}
                  onChange={(event) => setField("price", Number(event.target.value))}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Image URL
                <input
                  value={editing.image}
                  onChange={(event) => setField("image", event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Note
                <textarea
                  value={editing.note}
                  onChange={(event) => setField("note", event.target.value)}
                  rows={2}
                  className="mt-1 w-full rounded-lg border border-border px-3 py-2 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Fits (comma separated product slugs)
                <input
                  value={editing.fits.join(", ")}
                  onChange={(event) =>
                    setField(
                      "fits",
                      event.target.value
                        .split(",")
                        .map((slug) => slug.trim())
                        .filter(Boolean),
                    )
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-navy"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void save()}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                {busy ? "Saving…" : "Save accessory"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
