import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Modal, areaClass, confirmAction, fieldClass, labelClass } from "@/components/admin/AdminPage";
import { StatePill, Toast, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminPost } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/posts")({
  component: AdminPosts,
});

type Draft = Partial<AdminPost> & { title: string; slug: string; status: "draft" | "published" | "archived" };

const EMPTY: Draft = {
  title: "",
  slug: "",
  category: "",
  excerpt: "",
  body: "",
  image: "",
  readMinutes: 5,
  status: "draft",
  seoTitle: "",
  seoDescription: "",
};

function AdminPosts() {
  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ posts: AdminPost[] }>("/api/admin/posts");
      setPosts(res.posts);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not load posts.", "error");
    }
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing({ ...EMPTY });
    setIsNew(true);
  };

  const openEdit = (post: AdminPost) => {
    setEditing({ ...post });
    setIsNew(false);
  };

  const setField = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setEditing((current) => (current ? { ...current, [key]: value } : current));
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await adminFetch("/api/admin/posts", {
        method: "POST",
        body: editing.id ? { ...editing, id: editing.id } : { ...editing },
      });
      show(isNew ? `Post "${editing.title}" created` : `Post "${editing.title}" saved`);
      setEditing(null);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save post.", "error");
    } finally {
      setBusy(false);
    }
  };

  const togglePublish = async (post: AdminPost) => {
    const next = post.status === "published" ? "draft" : "published";
    try {
      await adminFetch("/api/admin/posts", { method: "POST", body: { id: post.id, status: next } });
      show(`${post.title} is now ${next}`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update post.", "error");
    }
  };

  const remove = async (post: AdminPost) => {
    if (!confirmAction(`Delete post "${post.title}"?`)) return;
    try {
      await adminFetch(`/api/admin/posts/${post.id}`, { method: "DELETE" });
      show(`Post "${post.title}" deleted`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete post.", "error");
    }
  };

  return (
    <AdminPage title="Blog posts" active="posts">
      <Toast message={message} tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {posts.length} blog posts. Published posts appear on the storefront blog; drafts stay hidden.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Add post
        </button>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Title</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Read</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {posts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No blog posts yet.
                  </td>
                </tr>
              ) : (
                posts.map((post) => (
                  <tr key={post.id} className="border-t border-border">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy">{post.title}</p>
                      <p className="font-mono text-xs text-muted-foreground">/{post.slug}</p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{post.category || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{post.readMinutes} min</td>
                    <td className="px-4 py-3">
                      <StatePill value={post.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => void togglePublish(post)}
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                        >
                          {post.status === "published" ? "Unpublish" : "Publish"}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(post)}
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void remove(post)}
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
        <Modal
          title={isNew ? "Add blog post" : `Edit “${editing.title}”`}
          onClose={() => setEditing(null)}
          width="max-w-3xl"
        >
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className={`${labelClass} sm:col-span-2`}>
              Title
              <input
                value={editing.title}
                onChange={(event) => setField("title", event.target.value)}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Slug
              <input
                value={editing.slug}
                onChange={(event) => setField("slug", event.target.value)}
                placeholder="lowercase-with-hyphens"
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Category
              <input
                value={editing.category ?? ""}
                onChange={(event) => setField("category", event.target.value)}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Status
              <select
                value={editing.status}
                onChange={(event) => setField("status", event.target.value as Draft["status"])}
                className={fieldClass}
              >
                <option value="draft">draft</option>
                <option value="published">published</option>
                <option value="archived">archived</option>
              </select>
            </label>
            <label className={labelClass}>
              Read minutes
              <input
                type="number"
                min={1}
                value={editing.readMinutes ?? 5}
                onChange={(event) => setField("readMinutes", Number(event.target.value))}
                className={fieldClass}
              />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Image URL
              <input
                value={editing.image ?? ""}
                onChange={(event) => setField("image", event.target.value)}
                className={fieldClass}
              />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Excerpt
              <textarea
                value={editing.excerpt ?? ""}
                onChange={(event) => setField("excerpt", event.target.value)}
                rows={2}
                className={areaClass}
              />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Body
              <textarea
                value={editing.body ?? ""}
                onChange={(event) => setField("body", event.target.value)}
                rows={10}
                className={areaClass}
              />
            </label>
            <label className={labelClass}>
              SEO title
              <input
                value={editing.seoTitle ?? ""}
                onChange={(event) => setField("seoTitle", event.target.value)}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              SEO description
              <input
                value={editing.seoDescription ?? ""}
                onChange={(event) => setField("seoDescription", event.target.value)}
                className={fieldClass}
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
              {busy ? "Saving…" : "Save post"}
            </button>
          </div>
        </Modal>
      )}
    </AdminPage>
  );
}
