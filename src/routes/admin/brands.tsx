import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Modal, Toggle, areaClass, confirmAction, fieldClass, labelClass } from "@/components/admin/AdminPage";
import { Toast, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminBrand } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/brands")({
  component: AdminBrands,
});

type Draft = {
  id?: number;
  slug: string;
  name: string;
  line: string;
  about: string;
  founded: string;
  flagship: string;
  logo: string;
  position: number;
  isPublished: boolean;
};

const EMPTY: Draft = {
  slug: "",
  name: "",
  line: "",
  about: "",
  founded: "",
  flagship: "",
  logo: "",
  position: 0,
  isPublished: true,
};

function AdminBrands() {
  const [brands, setBrands] = useState<AdminBrand[]>([]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ brands: AdminBrand[] }>("/api/admin/brands");
      setBrands(res.brands);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not load brands.", "error");
    }
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing({ ...EMPTY, position: brands.length });
    setIsNew(true);
  };

  const openEdit = (brand: AdminBrand) => {
    setEditing({ ...brand });
    setIsNew(false);
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      if (isNew) {
        await adminFetch("/api/admin/brands", { method: "POST", body: editing });
      } else {
        await adminFetch(`/api/admin/brands/${editing.slug}`, { method: "PATCH", body: editing });
      }
      show(isNew ? `Brand "${editing.name}" created` : `Brand "${editing.name}" saved`);
      setEditing(null);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save brand.", "error");
    } finally {
      setBusy(false);
    }
  };

  const togglePublished = async (brand: AdminBrand) => {
    try {
      await adminFetch(`/api/admin/brands/${brand.slug}`, {
        method: "PATCH",
        body: { isPublished: !brand.isPublished },
      });
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update brand.", "error");
    }
  };

  const remove = async (brand: AdminBrand) => {
    if (!confirmAction(`Delete brand "${brand.name}"? Brands with products cannot be deleted.`)) return;
    try {
      await adminFetch(`/api/admin/brands/${brand.slug}`, { method: "DELETE" });
      show(`Brand "${brand.name}" deleted`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete brand.", "error");
    }
  };

  return (
    <AdminPage title="Brands" active="brands">
      <Toast message={message} tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {brands.length} brands shown on the storefront brand pages.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Add brand
        </button>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Brand</th>
                <th className="px-4 py-2.5">Line</th>
                <th className="px-4 py-2.5">Flagship</th>
                <th className="px-4 py-2.5">Order</th>
                <th className="px-4 py-2.5">Published</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {brands.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No brands yet.
                  </td>
                </tr>
              ) : (
                brands.map((brand) => (
                  <tr key={brand.slug} className="border-t border-border">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy">{brand.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">{brand.slug}</p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{brand.line || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{brand.flagship || "—"}</td>
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">{brand.position}</td>
                    <td className="px-4 py-3">
                      <Toggle
                        checked={brand.isPublished}
                        onChange={() => void togglePublished(brand)}
                        label={`${brand.isPublished ? "Unpublish" : "Publish"} ${brand.name}`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(brand)}
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void remove(brand)}
                          className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <Modal title={isNew ? "Add brand" : `Edit ${editing.name}`} onClose={() => setEditing(null)} width="max-w-xl">
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              Slug
              <input
                value={editing.slug}
                disabled={!isNew}
                onChange={(event) => setEditing({ ...editing, slug: event.target.value })}
                className={`${fieldClass} disabled:bg-canvas`}
              />
            </label>
            <label className={labelClass}>
              Name
              <input
                value={editing.name}
                onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Line
              <input
                value={editing.line}
                onChange={(event) => setEditing({ ...editing, line: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Founded
              <input
                value={editing.founded}
                onChange={(event) => setEditing({ ...editing, founded: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Flagship product
              <input
                value={editing.flagship}
                onChange={(event) => setEditing({ ...editing, flagship: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Logo URL
              <input
                value={editing.logo}
                onChange={(event) => setEditing({ ...editing, logo: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              About
              <textarea
                value={editing.about}
                onChange={(event) => setEditing({ ...editing, about: event.target.value })}
                rows={3}
                className={areaClass}
              />
            </label>
            <label className={labelClass}>
              Order
              <input
                type="number"
                value={editing.position}
                onChange={(event) => setEditing({ ...editing, position: Number(event.target.value) })}
                className={fieldClass}
              />
            </label>
            <label className="mt-6 flex items-center gap-2 text-sm font-semibold text-navy">
              <input
                type="checkbox"
                checked={editing.isPublished}
                onChange={(event) => setEditing({ ...editing, isPublished: event.target.checked })}
              />
              Published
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
              {busy ? "Saving…" : "Save brand"}
            </button>
          </div>
        </Modal>
      )}
    </AdminPage>
  );
}
