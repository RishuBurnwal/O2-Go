import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

import { AdminPage, Modal, Toggle, confirmAction, fieldClass, labelClass } from "@/components/admin/AdminPage";
import { Toast, useToastMessage } from "@/components/admin/AdminShell";
import { adminFetch, AdminApiError } from "@/lib/admin-client";
import type { AdminCoupon } from "@/lib/admin-types";

export const Route = createFileRoute("/admin/coupons")({
  component: AdminCoupons,
});

type Draft = {
  id?: number;
  code: string;
  kind: "percent" | "fixed";
  value: number;
  minSubtotalCents: number;
  maxDiscountCents: string;
  startsAt: string;
  endsAt: string;
  usageLimit: string;
  isActive: boolean;
};

const EMPTY: Draft = {
  code: "",
  kind: "percent",
  value: 10,
  minSubtotalCents: 0,
  maxDiscountCents: "",
  startsAt: "",
  endsAt: "",
  usageLimit: "",
  isActive: true,
};

function AdminCoupons() {
  const [coupons, setCoupons] = useState<AdminCoupon[]>([]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const { message, tone, show } = useToastMessage();

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ coupons: AdminCoupon[] }>("/api/admin/coupons");
      setCoupons(res.coupons);
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not load coupons.", "error");
    }
  }, [show]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing({ ...EMPTY });
    setIsNew(true);
  };

  const openEdit = (coupon: AdminCoupon) => {
    setEditing({
      id: coupon.id,
      code: coupon.code,
      kind: coupon.kind,
      value: coupon.value,
      minSubtotalCents: coupon.minSubtotalCents,
      maxDiscountCents: coupon.maxDiscountCents === null ? "" : String(coupon.maxDiscountCents),
      startsAt: coupon.startsAt ?? "",
      endsAt: coupon.endsAt ?? "",
      usageLimit: coupon.usageLimit === null ? "" : String(coupon.usageLimit),
      isActive: coupon.isActive,
    });
    setIsNew(false);
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    const body = {
      code: editing.code,
      kind: editing.kind,
      value: editing.value,
      minSubtotalCents: editing.minSubtotalCents,
      maxDiscountCents: editing.maxDiscountCents === "" ? null : Number(editing.maxDiscountCents),
      startsAt: editing.startsAt || null,
      endsAt: editing.endsAt || null,
      usageLimit: editing.usageLimit === "" ? null : Number(editing.usageLimit),
      isActive: editing.isActive,
    };
    try {
      if (isNew) await adminFetch("/api/admin/coupons", { method: "POST", body });
      else await adminFetch(`/api/admin/coupons/${editing.id}`, { method: "PATCH", body });
      show(isNew ? `Coupon ${editing.code} created` : `Coupon ${editing.code} saved`);
      setEditing(null);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not save coupon.", "error");
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (coupon: AdminCoupon) => {
    try {
      await adminFetch(`/api/admin/coupons/${coupon.id}`, {
        method: "PATCH",
        body: { isActive: !coupon.isActive },
      });
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not update coupon.", "error");
    }
  };

  const remove = async (coupon: AdminCoupon) => {
    if (!confirmAction(`Delete coupon ${coupon.code}?`)) return;
    try {
      await adminFetch(`/api/admin/coupons/${coupon.id}`, { method: "DELETE" });
      show(`Coupon ${coupon.code} deleted`);
      await load();
    } catch (err) {
      show(err instanceof AdminApiError ? err.message : "Could not delete coupon.", "error");
    }
  };

  return (
    <AdminPage title="Coupons" active="coupons">
      <Toast message={message} tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {coupons.length} discount codes. Active coupons can be applied at checkout.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Add coupon
        </button>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-canvas text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Discount</th>
                <th className="px-4 py-2.5">Min subtotal</th>
                <th className="px-4 py-2.5">Used</th>
                <th className="px-4 py-2.5">Active</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {coupons.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No coupons yet.
                  </td>
                </tr>
              ) : (
                coupons.map((coupon) => (
                  <tr key={coupon.id} className="border-t border-border">
                    <td className="px-4 py-3 font-mono font-semibold text-navy">{coupon.code}</td>
                    <td className="px-4 py-3 text-navy">
                      {coupon.kind === "percent"
                        ? `${coupon.value}% off`
                        : `$${coupon.value.toFixed(2)} off`}
                      {coupon.maxDiscountCents !== null && (
                        <span className="ml-1 text-xs text-muted-foreground">
                          (max ${(coupon.maxDiscountCents / 100).toFixed(2)})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">
                      ${(coupon.minSubtotalCents / 100).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">
                      {coupon.usedCount}
                      {coupon.usageLimit !== null ? ` / ${coupon.usageLimit}` : ""}
                    </td>
                    <td className="px-4 py-3">
                      <Toggle
                        checked={coupon.isActive}
                        onChange={() => void toggleActive(coupon)}
                        label={`${coupon.isActive ? "Disable" : "Enable"} ${coupon.code}`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(coupon)}
                          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary hover:text-primary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void remove(coupon)}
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
        <Modal title={isNew ? "Add coupon" : `Edit ${editing.code}`} onClose={() => setEditing(null)} width="max-w-xl">
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              Code
              <input
                value={editing.code}
                onChange={(event) => setEditing({ ...editing, code: event.target.value.toUpperCase() })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Type
              <select
                value={editing.kind}
                onChange={(event) => setEditing({ ...editing, kind: event.target.value as Draft["kind"] })}
                className={fieldClass}
              >
                <option value="percent">Percent off</option>
                <option value="fixed">Fixed amount off</option>
              </select>
            </label>
            <label className={labelClass}>
              Value {editing.kind === "percent" ? "(%)" : "(USD)"}
              <input
                type="number"
                step="0.01"
                value={editing.value}
                onChange={(event) => setEditing({ ...editing, value: Number(event.target.value) })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Min subtotal (cents)
              <input
                type="number"
                value={editing.minSubtotalCents}
                onChange={(event) => setEditing({ ...editing, minSubtotalCents: Number(event.target.value) })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Max discount (cents, optional)
              <input
                type="number"
                value={editing.maxDiscountCents}
                onChange={(event) => setEditing({ ...editing, maxDiscountCents: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Usage limit (optional)
              <input
                type="number"
                value={editing.usageLimit}
                onChange={(event) => setEditing({ ...editing, usageLimit: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Starts at
              <input
                type="datetime-local"
                value={editing.startsAt}
                onChange={(event) => setEditing({ ...editing, startsAt: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Ends at
              <input
                type="datetime-local"
                value={editing.endsAt}
                onChange={(event) => setEditing({ ...editing, endsAt: event.target.value })}
                className={fieldClass}
              />
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold text-navy">
              <input
                type="checkbox"
                checked={editing.isActive}
                onChange={(event) => setEditing({ ...editing, isActive: event.target.checked })}
              />
              Active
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
              {busy ? "Saving…" : "Save coupon"}
            </button>
          </div>
        </Modal>
      )}
    </AdminPage>
  );
}
