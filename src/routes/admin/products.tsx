import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Modal, Toggle, areaClass, confirmAction, fieldClass, labelClass } from "@/components/admin/AdminPage";
import { StatusPill, Toast, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminBatteryOption, AdminBrand, AdminProduct } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/products")({
  component: AdminProducts,
});

const EMPTY_PRODUCT: AdminProduct = {
  slug: "",
  name: "",
  brand: "oxygo",
  type: "Portable",
  price: 0,
  listPrice: null,
  salePrice: null,
  saleStartsAt: null,
  saleEndsAt: null,
  image: "",
  gallery: [],
  tagline: "",
  short: "",
  description: "",
  weight: 0,
  settings: "",
  maxSetting: 0,
  battery: "",
  batteryHours: 0,
  warranty: "",
  noise: "",
  faa: false,
  sku: "",
  gtin: "",
  mpn: "",
  delivery: "",
  dimensions: "",
  bestFor: [],
  included: [],
  batteryOptions: [],
  status: "published",
  requiresRx: true,
  inventoryBehavior: "supplier_on_demand",
  stockStatus: "available",
  purchaseLimit: null,
  supplierRef: "",
  supplierCost: null,
  seoTitle: "",
  seoDescription: "",
  canonicalPolicy: "self",
  indexStatus: "index",
};

const STATUSES = ["published", "draft", "archived"] as const;
const INVENTORY_BEHAVIORS = ["supplier_on_demand", "in_stock", "backorder", "preorder", "discontinued"] as const;
const STOCK_STATUSES = ["available", "lead_time", "backorder", "unavailable"] as const;
const VARIANT_STOCK = ["in_stock", "out_of_stock", "backorder"] as const;
const CANONICAL_POLICIES = ["self", "parent", "none"] as const;
const INDEX_STATUSES = ["index", "noindex"] as const;

function toNumberOrNull(value: string): number | null {
  if (value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toIntOrNull(value: string): number | null {
  const n = toNumberOrNull(value);
  return n === null ? null : Math.trunc(n);
}

function toLines(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

function AdminProducts() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [brands, setBrands] = useState<AdminBrand[]>([]);
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);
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
    adminFetch<{ brands: AdminBrand[] }>("/api/admin/brands")
      .then((res) => setBrands(res.brands ?? []))
      .catch(() => setBrands([]));
  }, [load]);

  const openNew = () => {
    const defaultBrand = brands[0]?.slug ?? "oxygo";
    setEditing({ ...EMPTY_PRODUCT, brand: defaultBrand, batteryOptions: [] });
    setIsNew(true);
  };

  const openEdit = (product: AdminProduct) => {
    setEditing({ ...product, batteryOptions: (product.batteryOptions ?? []).map((o) => ({ ...o })) });
    setIsNew(false);
  };

  const setField = <K extends keyof AdminProduct>(key: K, value: AdminProduct[K]) => {
    setEditing((current) => (current ? { ...current, [key]: value } : current));
  };

  const setVariant = (index: number, patch: Partial<AdminBatteryOption>) => {
    setEditing((current) => {
      if (!current) return current;
      const next = current.batteryOptions.map((item, i) => (i === index ? { ...item, ...patch } : item));
      return { ...current, batteryOptions: next };
    });
  };

  const addVariant = () => {
    setEditing((current) => {
      if (!current) return current;
      const next: AdminBatteryOption = {
        id: `opt-${Date.now().toString(36)}`,
        label: "",
        price: current.price,
        sku: "",
        stockStatus: "in_stock",
        isActive: true,
      };
      return { ...current, batteryOptions: [...current.batteryOptions, next] };
    });
  };

  const removeVariant = (index: number) => {
    setEditing((current) => {
      if (!current) return current;
      return { ...current, batteryOptions: current.batteryOptions.filter((_, i) => i !== index) };
    });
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

  const toggleStatus = async (product: AdminProduct) => {
    const next = (product.status ?? "published") === "published" ? "draft" : "published";
    setToggling(product.slug);
    try {
      await adminFetch("/api/admin/products", { method: "POST", body: { slug: product.slug, status: next } });
      show(`${product.name} is now ${next === "published" ? "visible on the store" : "hidden (draft)"}`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update status.", "error");
    } finally {
      setToggling(null);
    }
  };

  const remove = async (product: AdminProduct) => {
    if (!confirmAction(`Delete product "${product.name}"?`)) return;
    try {
      await adminFetch("/api/admin/products", { method: "DELETE", body: { slug: product.slug } });
      show(`Product ${product.slug} deleted`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete product.", "error");
    }
  };

  return (
    <AdminPage title="Products" active="products">
      <Toast message={message} tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {products.length} products in the database. Toggle <strong>Live</strong> to show or hide a product on the
          storefront instantly.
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
                <th className="px-4 py-2.5">Rx / Stock</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Live on store</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No products yet.
                  </td>
                </tr>
              ) : (
                products.map((product) => {
                  const status = product.status ?? "published";
                  return (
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
                      <td className="px-4 py-3">
                        <p className="font-semibold tabular-nums">${product.price.toFixed(2)}</p>
                        {(product.listPrice ?? 0) > product.price && (
                          <p className="text-xs text-muted-foreground line-through">
                            ${(product.listPrice ?? 0).toFixed(2)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-semibold text-navy">
                          {product.requiresRx === false ? "No Rx" : "Rx required"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {(product.stockStatus ?? "available").replace(/_/g, " ")}
                          {product.purchaseLimit ? ` · limit ${product.purchaseLimit}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill status={status} />
                      </td>
                      <td className="px-4 py-3">
                        <Toggle
                          checked={status === "published"}
                          disabled={toggling === product.slug}
                          onChange={() => void toggleStatus(product)}
                          label={`${status === "published" ? "Hide" : "Publish"} ${product.name}`}
                        />
                      </td>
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <Modal
          title={isNew ? "Add product" : `Edit ${editing.name}`}
          onClose={() => setEditing(null)}
        >
          <section className="mt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Core details</h3>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                Slug
                <input
                  value={editing.slug}
                  disabled={!isNew}
                  onChange={(event) => setField("slug", event.target.value)}
                  className={`${fieldClass} disabled:bg-canvas`}
                />
              </label>
              <label className={labelClass}>
                SKU
                <input
                  value={editing.sku}
                  onChange={(event) => setField("sku", event.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                Name
                <input
                  value={editing.name}
                  onChange={(event) => setField("name", event.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                Brand
                <select
                  value={editing.brand}
                  onChange={(event) => setField("brand", event.target.value)}
                  className={fieldClass}
                >
                  {(brands.length > 0
                    ? brands
                    : [{ id: 0, slug: editing.brand, name: editing.brand, line: "", about: "", founded: "", flagship: "", logo: "", position: 0, isPublished: true } as AdminBrand]
                  ).map((brand) => (
                    <option key={brand.slug} value={brand.slug}>
                      {brand.name || brand.slug}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Type
                <select
                  value={editing.type}
                  onChange={(event) => setField("type", event.target.value as "Portable" | "Home")}
                  className={fieldClass}
                >
                  <option value="Portable">Portable</option>
                  <option value="Home">Home</option>
                </select>
              </label>
              <label className={labelClass}>
                Status
                <select
                  value={editing.status ?? "published"}
                  onChange={(event) => setField("status", event.target.value as AdminProduct["status"])}
                  className={fieldClass}
                >
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                Image URL
                <input
                  value={editing.image}
                  onChange={(event) => setField("image", event.target.value)}
                  className={fieldClass}
                />
              </label>
            </div>
          </section>

          <section className="mt-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Pricing & sale</h3>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                Price (USD)
                <input
                  type="number"
                  step="0.01"
                  value={editing.price}
                  onChange={(event) => setField("price", Number(event.target.value))}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                List price (optional, shown struck through)
                <input
                  type="number"
                  step="0.01"
                  value={editing.listPrice ?? ""}
                  onChange={(event) => setField("listPrice", toNumberOrNull(event.target.value))}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                Sale price (optional)
                <input
                  type="number"
                  step="0.01"
                  value={editing.salePrice ?? ""}
                  onChange={(event) => setField("salePrice", toNumberOrNull(event.target.value))}
                  className={fieldClass}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className={labelClass}>
                  Sale starts
                  <input
                    type="datetime-local"
                    value={editing.saleStartsAt ? editing.saleStartsAt.slice(0, 16) : ""}
                    onChange={(event) => setField("saleStartsAt", event.target.value || null)}
                    className={fieldClass}
                  />
                </label>
                <label className={labelClass}>
                  Sale ends
                  <input
                    type="datetime-local"
                    value={editing.saleEndsAt ? editing.saleEndsAt.slice(0, 16) : ""}
                    onChange={(event) => setField("saleEndsAt", event.target.value || null)}
                    className={fieldClass}
                  />
                </label>
              </div>
            </div>
          </section>

          <section className="mt-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Compliance & inventory</h3>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-sm font-semibold text-navy">
                <input
                  type="checkbox"
                  checked={editing.requiresRx !== false}
                  onChange={(event) => setField("requiresRx", event.target.checked)}
                />
                Requires prescription (Rx)
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold text-navy">
                <input
                  type="checkbox"
                  checked={editing.faa}
                  onChange={(event) => setField("faa", event.target.checked)}
                />
                FAA accepted
              </label>
              <label className={labelClass}>
                Inventory behaviour
                <select
                  value={editing.inventoryBehavior ?? "supplier_on_demand"}
                  onChange={(event) => setField("inventoryBehavior", event.target.value)}
                  className={fieldClass}
                >
                  {INVENTORY_BEHAVIORS.map((v) => (
                    <option key={v} value={v}>
                      {v.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Stock status
                <select
                  value={editing.stockStatus ?? "available"}
                  onChange={(event) => setField("stockStatus", event.target.value)}
                  className={fieldClass}
                >
                  {STOCK_STATUSES.map((v) => (
                    <option key={v} value={v}>
                      {v.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Purchase limit per order (optional)
                <input
                  type="number"
                  min={1}
                  value={editing.purchaseLimit ?? ""}
                  onChange={(event) => setField("purchaseLimit", toIntOrNull(event.target.value))}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                Supplier reference
                <input
                  value={editing.supplierRef ?? ""}
                  onChange={(event) => setField("supplierRef", event.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                Supplier cost (USD, internal)
                <input
                  type="number"
                  step="0.01"
                  value={editing.supplierCost ?? ""}
                  onChange={(event) => setField("supplierCost", toNumberOrNull(event.target.value))}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                GTIN
                <input
                  value={editing.gtin ?? ""}
                  onChange={(event) => setField("gtin", event.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                MPN
                <input
                  value={editing.mpn ?? ""}
                  onChange={(event) => setField("mpn", event.target.value)}
                  className={fieldClass}
                />
              </label>
            </div>
          </section>

          <section className="mt-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Specs & copy</h3>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                Tagline
                <input
                  value={editing.tagline}
                  onChange={(event) => setField("tagline", event.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                Weight (lb)
                <input
                  type="number"
                  step="0.1"
                  value={editing.weight}
                  onChange={(event) => setField("weight", Number(event.target.value))}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                Flow settings
                <input
                  value={editing.settings}
                  onChange={(event) => setField("settings", event.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                Max setting
                <input
                  type="number"
                  value={editing.maxSetting}
                  onChange={(event) => setField("maxSetting", Number(event.target.value))}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                Battery
                <input
                  value={editing.battery}
                  onChange={(event) => setField("battery", event.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                Battery hours
                <input
                  type="number"
                  step="0.1"
                  value={editing.batteryHours}
                  onChange={(event) => setField("batteryHours", Number(event.target.value))}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                Warranty
                <input
                  value={editing.warranty}
                  onChange={(event) => setField("warranty", event.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className={labelClass}>
                Noise
                <input
                  value={editing.noise}
                  onChange={(event) => setField("noise", event.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                Short description
                <textarea
                  value={editing.short}
                  onChange={(event) => setField("short", event.target.value)}
                  rows={2}
                  className={areaClass}
                />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                Full description
                <textarea
                  value={editing.description ?? ""}
                  onChange={(event) => setField("description", event.target.value)}
                  rows={4}
                  className={areaClass}
                />
              </label>
            </div>
          </section>

          <section className="mt-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">SEO</h3>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <label className={`${labelClass} sm:col-span-2`}>
                SEO title
                <input
                  value={editing.seoTitle ?? ""}
                  onChange={(event) => setField("seoTitle", event.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                SEO description
                <textarea
                  value={editing.seoDescription ?? ""}
                  onChange={(event) => setField("seoDescription", event.target.value)}
                  rows={2}
                  className={areaClass}
                />
              </label>
              <label className={labelClass}>
                Canonical policy
                <select
                  value={editing.canonicalPolicy ?? "self"}
                  onChange={(event) => setField("canonicalPolicy", event.target.value)}
                  className={fieldClass}
                >
                  {CANONICAL_POLICIES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Search index status
                <select
                  value={editing.indexStatus ?? "index"}
                  onChange={(event) => setField("indexStatus", event.target.value)}
                  className={fieldClass}
                >
                  {INDEX_STATUSES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section className="mt-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Media & content lists
            </h3>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <label className={`${labelClass} sm:col-span-2`}>
                Gallery image URLs (one per line)
                <textarea
                  value={(editing.gallery ?? []).join("\n")}
                  onChange={(event) => setField("gallery", toLines(event.target.value))}
                  rows={3}
                  className={areaClass}
                />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                Best for (one per line)
                <textarea
                  value={(editing.bestFor ?? []).join("\n")}
                  onChange={(event) => setField("bestFor", toLines(event.target.value))}
                  rows={3}
                  className={areaClass}
                />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                What's included (one per line)
                <textarea
                  value={(editing.included ?? []).join("\n")}
                  onChange={(event) => setField("included", toLines(event.target.value))}
                  rows={3}
                  className={areaClass}
                />
              </label>
            </div>
          </section>

          <section className="mt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Battery / accessory options
              </h3>
              <button
                type="button"
                onClick={addVariant}
                className="rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
              >
                Add option
              </button>
            </div>
            {editing.batteryOptions.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">No options yet.</p>
            ) : (
              <div className="mt-2 space-y-2">
                {editing.batteryOptions.map((option, index) => (
                  <div key={index} className="grid gap-2 rounded-xl border border-border p-2 sm:grid-cols-12">
                    <input
                      aria-label="Option id"
                      value={option.id}
                      onChange={(event) => setVariant(index, { id: event.target.value })}
                      placeholder="id"
                      className={`${fieldClass} sm:col-span-2`}
                    />
                    <input
                      aria-label="Option label"
                      value={option.label}
                      onChange={(event) => setVariant(index, { label: event.target.value })}
                      placeholder="Label"
                      className={`${fieldClass} sm:col-span-4`}
                    />
                    <input
                      aria-label="Option price"
                      type="number"
                      step="0.01"
                      value={option.price}
                      onChange={(event) => setVariant(index, { price: Number(event.target.value) })}
                      placeholder="Price"
                      className={`${fieldClass} sm:col-span-2`}
                    />
                    <input
                      aria-label="Option SKU"
                      value={option.sku ?? ""}
                      onChange={(event) => setVariant(index, { sku: event.target.value })}
                      placeholder="SKU"
                      className={`${fieldClass} sm:col-span-2`}
                    />
                    <select
                      aria-label="Option stock"
                      value={option.stockStatus ?? "in_stock"}
                      onChange={(event) => setVariant(index, { stockStatus: event.target.value })}
                      className={`${fieldClass} sm:col-span-1`}
                    >
                      {VARIANT_STOCK.map((v) => (
                        <option key={v} value={v}>
                          {v.replace(/_/g, " ")}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => removeVariant(index)}
                      className="rounded-lg border border-red-300 px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 sm:col-span-1"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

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
        </Modal>
      )}
    </AdminPage>
  );
}
