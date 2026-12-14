import { useState } from "react";
import { Check, PackagePlus, X } from "lucide-react";
import { attachmentOptions, money } from "@/lib/catalog";
import { useCart } from "./cart";
import { cn } from "@/lib/utils";
import { useDialogA11y } from "./useDialogA11y";

export function AddOnsModal() {
  const { addonsOpen, closeAddons, addAccessory, cartSlugs, ownedAccessoryIds } = useCart();
  const [picked, setPicked] = useState<string[]>([]);
  const dialogRef = useDialogA11y(addonsOpen, closeAddons);
  if (!addonsOpen) return null;

  const options = attachmentOptions(cartSlugs, ownedAccessoryIds);
  const pickedOptions = options.filter((a) => picked.includes(a.id));
  const pickedTotal = pickedOptions.reduce((sum, a) => sum + a.price, 0);
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-center bg-navy/50 p-4 animate-fade-in"
      onClick={closeAddons}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="card-soft flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden animate-pop outline-none"
        role="dialog"
        aria-modal="true"
        aria-labelledby="addons-title"
        aria-describedby="addons-desc"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border p-4 sm:p-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-mint text-success">
              <PackagePlus className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 id="addons-title" className="text-xl font-extrabold text-navy">
                Complete your setup
              </h2>
              <p id="addons-desc" className="text-sm text-muted-foreground">
                These accessories fit the products in your cart. Anything already included in the
                box is removed, so you only see compatible extras.
              </p>
            </div>
          </div>
          <button
            onClick={closeAddons}
            aria-label="Close attachments"
            className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-canvas"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {options.length === 0 ? (
            <p className="p-6 text-center font-semibold text-navy">
              Everything compatible is already in your cart or included in the box.
            </p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {options.map((a) => {
                const on = picked.includes(a.id);
                return (
                  <li key={a.id}>
                    <button
                      onClick={() => toggle(a.id)}
                      aria-pressed={on}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl border-2 p-3 text-left transition-colors",
                        on ? "border-primary bg-sky" : "border-border hover:border-primary/40",
                      )}
                    >
                      <img
                        src={a.image}
                        alt=""
                        className="size-14 shrink-0 rounded-lg bg-canvas object-cover"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold leading-snug text-navy">{a.name}</span>
                        <span className="block text-xs text-muted-foreground">{a.note}</span>
                        <span className="mt-0.5 block text-sm font-bold tabular-nums text-primary">
                          + {money(a.price)}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "grid size-6 shrink-0 place-items-center rounded-full border-2",
                          on
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border",
                        )}
                      >
                        {on && <Check className="size-4" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-canvas p-4 sm:p-5">
          {options.length === 0 ? (
            <>
              <p className="hidden text-sm text-muted-foreground sm:block">
                No extras left to add.
              </p>
              <button
                onClick={closeAddons}
                className="ml-auto h-11 rounded-xl bg-primary px-6 font-semibold text-primary-foreground"
              >
                Close
              </button>
            </>
          ) : (
            <>
              <button
                onClick={closeAddons}
                className="h-11 shrink-0 rounded-xl px-3 font-semibold text-muted-foreground hover:text-navy"
              >
                No thanks
              </button>
              <button
                onClick={() => {
                  pickedOptions.forEach(addAccessory);
                  setPicked([]);
                  closeAddons();
                }}
                disabled={pickedOptions.length === 0}
                className="h-11 min-w-0 rounded-xl bg-primary px-4 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-40 sm:px-6"
              >
                {pickedOptions.length === 0
                  ? "Add attachments"
                  : `Add ${pickedOptions.length} attachment${pickedOptions.length > 1 ? "s" : ""} · ${money(pickedTotal)}`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
