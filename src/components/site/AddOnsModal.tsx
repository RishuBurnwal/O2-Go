import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, PackagePlus, ShoppingBag, X } from "lucide-react";
import { attachmentOptions, money, useCatalogVersion } from "@/lib/catalog";
import { useCart } from "./cart";
import { cn } from "@/lib/utils";
import { useDialogA11y } from "./useDialogA11y";

export function AddOnsModal() {
  useCatalogVersion();
  const { addonsOpen, closeAddons, addAccessory, cartSlugs } = useCart();
  const navigate = useNavigate();
  const [picked, setPicked] = useState<string[]>([]);
  const dialogRef = useDialogA11y(addonsOpen, closeAddons);
  // Only treat a backdrop click as "close" when the press BEGAN on the backdrop.
  // A fast right-to-left text selection can end on the backdrop, and a naive
  // onClick would then close the dialog mid-selection (the reported glitch).
  const downOnBackdrop = useRef(false);

  // Every time the modal opens we recompute options from the live cart, so a
  // repeat "add to cart" always shows attachments again (never an empty popup).
  useEffect(() => {
    if (addonsOpen) setPicked([]);
  }, [addonsOpen]);

  if (!addonsOpen) return null;

  // No owned-id filter here: the dialog must always offer the compatible
  // attachments, including on a repeat "Add more" when they are already in the cart.
  const options = attachmentOptions(cartSlugs);
  const pickedOptions = options.filter((a) => picked.includes(a.id));
  const pickedTotal = pickedOptions.reduce((sum, a) => sum + a.price, 0);
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  // Whichever button closes the dialog, anything the shopper ticked is added
  // first — leaving via "Continue shopping" must not drop the selected extras.
  // The main button goes straight to checkout (the cart drawer is skipped).
  const finish = (destination: "checkout" | "shopping") => {
    pickedOptions.forEach(addAccessory);
    setPicked([]);
    closeAddons();
    if (destination === "checkout") navigate({ to: "/checkout" });
  };

  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-center bg-navy/50 p-4 animate-fade-in"
      onMouseDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (downOnBackdrop.current && e.target === e.currentTarget) closeAddons();
      }}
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
                These accessories fit the products in your cart. Pick any extras now, or continue
                without them.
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

        <div className="flex shrink-0 flex-col gap-3 border-t border-border bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="min-w-0 sm:flex-1">
            {pickedOptions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No attachments selected — you can still add them from the cart.
              </p>
            ) : (
              <p className="text-sm font-semibold text-navy" aria-live="polite">
                {pickedOptions.length} attachment{pickedOptions.length > 1 ? "s" : ""} added ·{" "}
                <span className="text-primary tabular-nums">+ {money(pickedTotal)}</span>
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button
              onClick={() => finish("shopping")}
              className="order-2 h-11 shrink-0 rounded-xl px-3 font-semibold text-muted-foreground hover:text-navy sm:order-1"
            >
              Continue shopping
            </button>
            <button
              onClick={() => finish("checkout")}
              className="order-1 flex h-11 min-w-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/90 sm:order-2 sm:px-6"
            >
              <ShoppingBag className="size-4 shrink-0" />
              {pickedOptions.length > 0
                ? `Proceed to checkout · + ${money(pickedTotal)}`
                : "Continue without attachments"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
