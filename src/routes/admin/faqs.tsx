import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Modal, Toggle, areaClass, confirmAction, fieldClass, labelClass } from "@/components/admin/AdminPage";
import { Toast, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminFaq, AdminProduct } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/faqs")({
  component: AdminFaqs,
});

type Draft = {
  id?: number;
  productSlug: string;
  question: string;
  answer: string;
  position: number;
  isPublished: boolean;
};

const EMPTY: Draft = { productSlug: "", question: "", answer: "", position: 0, isPublished: true };

function AdminFaqs() {
  const [faqs, setFaqs] = useState<AdminFaq[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const [faqsRes, productsRes] = await Promise.all([
        adminFetch<{ faqs: AdminFaq[] }>("/api/admin/faqs"),
        adminFetch<{ products: AdminProduct[] }>("/api/admin/products"),
      ]);
      setFaqs(faqsRes.faqs);
      setProducts(productsRes.products);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not load FAQs.", "error");
    }
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing({ ...EMPTY, position: faqs.length });
    setIsNew(true);
  };

  const openEdit = (faq: AdminFaq) => {
    setEditing({ ...faq, productSlug: faq.productSlug ?? "" });
    setIsNew(false);
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    const body = { ...editing, productSlug: editing.productSlug || null };
    try {
      if (isNew) await adminFetch("/api/admin/faqs", { method: "POST", body });
      else await adminFetch(`/api/admin/faqs/${editing.id}`, { method: "PATCH", body });
      show(isNew ? "FAQ created" : "FAQ saved");
      setEditing(null);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save FAQ.", "error");
    } finally {
      setBusy(false);
    }
  };

  const togglePublished = async (faq: AdminFaq) => {
    try {
      await adminFetch(`/api/admin/faqs/${faq.id}`, {
        method: "PATCH",
        body: { isPublished: !faq.isPublished },
      });
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update FAQ.", "error");
    }
  };

  const remove = async (faq: AdminFaq) => {
    if (!confirmAction("Delete this FAQ?")) return;
    try {
      await adminFetch(`/api/admin/faqs/${faq.id}`, { method: "DELETE" });
      show("FAQ deleted");
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete FAQ.", "error");
    }
  };

  return (
    <AdminPage title="FAQs" active="faqs">
      <Toast message={message} tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {faqs.length} FAQs. Published FAQs appear on product and help pages.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Add FAQ
        </button>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Question</th>
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5">Order</th>
                <th className="px-4 py-2.5">Published</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {faqs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No FAQs yet.
                  </td>
                </tr>
              ) : (
                faqs.map((faq) => (
                  <tr key={faq.id} className="border-t border-border align-top">
                    <td className="max-w-lg px-4 py-3">
                      <p className="font-semibold text-navy">{faq.question}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{faq.answer}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {faq.productSlug ?? "All products"}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">{faq.position}</td>
                    <td className="px-4 py-3">
                      <Toggle
                        checked={faq.isPublished}
                        onChange={() => void togglePublished(faq)}
                        label={`${faq.isPublished ? "Unpublish" : "Publish"} FAQ`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(faq)}
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void remove(faq)}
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
        <Modal title={isNew ? "Add FAQ" : "Edit FAQ"} onClose={() => setEditing(null)} width="max-w-xl">
          <div className="mt-4 grid gap-3">
            <label className={labelClass}>
              Question
              <input
                value={editing.question}
                onChange={(event) => setEditing({ ...editing, question: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Answer
              <textarea
                value={editing.answer}
                onChange={(event) => setEditing({ ...editing, answer: event.target.value })}
                rows={4}
                className={areaClass}
              />
            </label>
            <label className={labelClass}>
              Product (leave empty for general)
              <select
                value={editing.productSlug}
                onChange={(event) => setEditing({ ...editing, productSlug: event.target.value })}
                className={fieldClass}
              >
                <option value="">All products</option>
                {products.map((product) => (
                  <option key={product.slug} value={product.slug}>
                    {product.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                Position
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
              {busy ? "Saving…" : "Save FAQ"}
            </button>
          </div>
        </Modal>
      )}
    </AdminPage>
  );
}
