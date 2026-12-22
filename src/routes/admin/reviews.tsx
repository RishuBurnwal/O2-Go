import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Modal, areaClass, confirmAction, fieldClass, labelClass } from "@/components/admin/AdminPage";
import { StatePill, Toast, formatDate, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminProduct, AdminReview } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/reviews")({
  component: AdminReviews,
});

type Draft = {
  id?: number;
  productSlug: string;
  authorName: string;
  city: string;
  rating: number;
  title: string;
  body: string;
  status: AdminReview["status"];
  isVerified: boolean;
};

const EMPTY: Draft = {
  productSlug: "",
  authorName: "",
  city: "",
  rating: 5,
  title: "",
  body: "",
  status: "pending",
  isVerified: false,
};

function AdminReviews() {
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const [res, prodRes] = await Promise.all([
        adminFetch<{ reviews: AdminReview[] }>("/api/admin/reviews"),
        adminFetch<{ products: AdminProduct[] }>("/api/admin/products").catch(() => ({ products: [] as AdminProduct[] })),
      ]);
      setReviews(res.reviews);
      setProducts(prodRes.products ?? []);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not load reviews.", "error");
    }
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing({ ...EMPTY });
    setIsNew(true);
  };

  const openEdit = (review: AdminReview) => {
    setEditing({ ...review, productSlug: review.productSlug ?? "" });
    setIsNew(false);
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    const body = { ...editing, productSlug: editing.productSlug || null };
    try {
      if (isNew) await adminFetch("/api/admin/reviews", { method: "POST", body });
      else await adminFetch(`/api/admin/reviews/${editing.id}`, { method: "PATCH", body });
      show(isNew ? "Review created" : "Review saved");
      setEditing(null);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save review.", "error");
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (review: AdminReview, status: AdminReview["status"]) => {
    try {
      await adminFetch(`/api/admin/reviews/${review.id}`, { method: "PATCH", body: { status } });
      show(`Review marked ${status}`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update review.", "error");
    }
  };

  const remove = async (review: AdminReview) => {
    if (!confirmAction(`Delete review by ${review.authorName}?`)) return;
    try {
      await adminFetch(`/api/admin/reviews/${review.id}`, { method: "DELETE" });
      show("Review deleted");
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete review.", "error");
    }
  };

  return (
    <AdminPage title="Reviews" active="reviews">
      <Toast message={message} tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {reviews.length} customer reviews. Only published reviews show on the storefront.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Add review
        </button>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Review</th>
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5">Rating</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {reviews.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No reviews yet.
                  </td>
                </tr>
              ) : (
                reviews.map((review) => (
                  <tr key={review.id} className="border-t border-border align-top">
                    <td className="max-w-md px-4 py-3">
                      <p className="font-semibold text-navy">
                        {review.title || "Untitled"} ·{" "}
                        <span className="font-normal text-muted-foreground">
                          {review.authorName}
                          {review.city ? `, ${review.city}` : ""}
                        </span>
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{review.body}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {review.productSlug ?? "—"}
                    </td>
                    <td className="px-4 py-3 font-semibold text-amber-600">{"★".repeat(review.rating)}</td>
                    <td className="px-4 py-3">
                      <StatePill value={review.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{formatDate(review.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {review.status !== "published" ? (
                          <button
                            type="button"
                            onClick={() => void setStatus(review, "published")}
                            className="rounded-lg border border-success/50 px-3 py-1.5 text-xs font-semibold text-success hover:bg-mint"
                          >
                            Publish
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void setStatus(review, "hidden")}
                            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                          >
                            Hide
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(review)}
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void remove(review)}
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
        <Modal title={isNew ? "Add review" : "Edit review"} onClose={() => setEditing(null)} width="max-w-xl">
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              Author
              <input
                value={editing.authorName}
                onChange={(event) => setEditing({ ...editing, authorName: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              City
              <input
                value={editing.city}
                onChange={(event) => setEditing({ ...editing, city: event.target.value })}
                className={fieldClass}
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
            <label className={labelClass}>
              Rating
              <select
                value={editing.rating}
                onChange={(event) => setEditing({ ...editing, rating: Number(event.target.value) })}
                className={fieldClass}
              >
                {[5, 4, 3, 2, 1].map((rating) => (
                  <option key={rating} value={rating}>
                    {rating} star{rating > 1 ? "s" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Title
              <input
                value={editing.title}
                onChange={(event) => setEditing({ ...editing, title: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Review
              <textarea
                value={editing.body}
                onChange={(event) => setEditing({ ...editing, body: event.target.value })}
                rows={3}
                className={areaClass}
              />
            </label>
            <label className={labelClass}>
              Status
              <select
                value={editing.status}
                onChange={(event) => setEditing({ ...editing, status: event.target.value as Draft["status"] })}
                className={fieldClass}
              >
                <option value="pending">pending</option>
                <option value="published">published</option>
                <option value="hidden">hidden</option>
              </select>
            </label>
            <label className="mt-6 flex items-center gap-2 text-sm font-semibold text-navy">
              <input
                type="checkbox"
                checked={editing.isVerified}
                onChange={(event) => setEditing({ ...editing, isVerified: event.target.checked })}
              />
              Verified buyer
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
              {busy ? "Saving…" : "Save review"}
            </button>
          </div>
        </Modal>
      )}
    </AdminPage>
  );
}
