import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { useAdminAuth } from "@/components/admin/AdminAuth";
import { AdminShell, Toast, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminProduct } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/products")({
  component: AdminProducts,
});

const EMPTY_PRODUCT: AdminProduct = {
  slug: "",
  name: "",
  brand: "oxygo",
  type: "Portable",
  price: 0,
  image: "",
  gallery: [],
  tagline: "",
  short: "",
  weight: 0,
  settings: "",
  maxSetting: 0,
  battery: "",
  batteryHours: 0,
  warranty: "",
  noise: "",
  faa: false,
  sku: "",
  delivery: "",
  dimensions: "",
  bestFor: [],
  included: [],
  batteryOptions: [],
};

function AdminProducts() {
  const { username, signOut } = useAdminAuth();
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ products: AdminProduct[] }>("/api/admin/products");
      setProducts(res.products);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not load products.", "error");
    }
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing({ ...EMPTY_PRODUCT });
    setIsNew(true);
  };

  const openEdit = (product: AdminProduct) => {
    setEditing({ ...product, batteryOptions: product.batteryOptions.map((o) => ({ ...o })) });
    setIsNew(false);
  };

  const setField = <K extends keyof AdminProduct>(key: K, value: AdminProduct[K]) => {
    setEditing((current) => (current ? { ...current, [key]: value } : current));
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await adminFetch("/api/admin/products", { method: "POST", body: editing });
      show(isNew ? `Product ${editing.slug} created` : `Product ${editing.slug} saved`);
      setEditing(null);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save product.", "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (product: AdminProduct) => {
    if (typeof window !== "undefined" && !window.confirm(`Delete product "${product.name}"?`)) return;
    try {
      await adminFetch("/api/admin/products", { method: "DELETE", body: { slug: product.slug } });
      show(`Product ${product.slug} deleted`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete product.", "error");
    }
  };

  return (
    <AdminShell
      title="Products"
      active="products"
      username={username ?? "admin"}
      onSignOut={() => void signOut()}
    >
      <Toast message={message} tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {products.length} products stored in SQLite. Changes apply to the admin database; run
          <code className="mx-1 rounded bg-canvas px-1.5 py-0.5 text-xs">node scripts/export-catalog.ts</code>
          to regenerate the static storefront catalog.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Add product
        </button>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5">Brand</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Price</th>
                <th className="px-4 py-2.5">SKU</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.slug} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={product.image}
                        alt=""
                        className="size-10 rounded-lg border border-border bg-canvas object-contain p-1"
                      />
                      <div>
                        <p className="font-semibold text-navy">{product.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">{product.slug}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 capitalize">{product.brand}</td>
                  <td className="px-4 py-3">{product.type}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">${product.price.toFixed(2)}</td>
                  <td className="px-4 py-3 font-mono text-xs">{product.sku}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(product)}
                        className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(product)}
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
          aria-label={isNew ? "Add product" : `Edit ${editing.name}`}
          className="fixed inset-0 z-40 grid place-items-center bg-navy/40 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setEditing(null);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-white p-5 shadow-xl animate-pop">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-navy">
                {isNew ? "Add product" : "Edit product"}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-navy"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold text-navy">
                Slug
                <input
                  value={editing.slug}
                  disabled={!isNew}
                  onChange={(event) => setField("slug", event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal disabled:bg-canvas"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                SKU
                <input
                  value={editing.sku}
                  onChange={(event) => setField("sku", event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy sm:col-span-2">
                Name
                <input
                  value={editing.name}
                  onChange={(event) => setField("name", event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Brand
                <select
                  value={editing.brand}
                  onChange={(event) => setField("brand", event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-white px-3 font-normal"
                >
                  {["inogen", "oxygo", "caire", "philips", "arya"].map((brand) => (
                    <option key={brand} value={brand}>
                      {brand}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold text-navy">
                Type
                <select
                  value={editing.type}
                  onChange={(event) => setField("type", event.target.value as "Portable" | "Home")}
                  className="mt-1 h-10 w-full rounded-lg border border-border bg-white px-3 font-normal"
                >
                  <option value="Portable">Portable</option>
                  <option value="Home">Home</option>
                </select>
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
                Weight (lb)
                <input
                  type="number"
                  step="0.1"
                  value={editing.weight}
                  onChange={(event) => setField("weight", Number(event.target.value))}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Flow settings
                <input
                  value={editing.settings}
                  onChange={(event) => setField("settings", event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Max setting
                <input
                  type="number"
                  value={editing.maxSetting}
                  onChange={(event) => setField("maxSetting", Number(event.target.value))}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Battery
                <input
                  value={editing.battery}
                  onChange={(event) => setField("battery", event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Battery hours
                <input
                  type="number"
                  step="0.1"
                  value={editing.batteryHours}
                  onChange={(event) => setField("batteryHours", Number(event.target.value))}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Warranty
                <input
                  value={editing.warranty}
                  onChange={(event) => setField("warranty", event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy">
                Noise
                <input
                  value={editing.noise}
                  onChange={(event) => setField("noise", event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy sm:col-span-2">
                Image URL
                <input
                  value={editing.image}
                  onChange={(event) => setField("image", event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy sm:col-span-2">
                Tagline
                <input
                  value={editing.tagline}
                  onChange={(event) => setField("tagline", event.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-border px-3 font-normal"
                />
              </label>
              <label className="text-sm font-semibold text-navy sm:col-span-2">
                Short description
                <textarea
                  value={editing.short}
                  onChange={(event) => setField("short", event.target.value)}
                  rows={3}
                  className="mt-1 w-full rounded-lg border border-border px-3 py-2 font-normal"
                />
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold text-navy">
                <input
                  type="checkbox"
                  checked={editing.faa}
                  onChange={(event) => setField("faa", event.target.checked)}
                />
                FAA accepted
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
                {busy ? "Saving…" : "Save product"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
