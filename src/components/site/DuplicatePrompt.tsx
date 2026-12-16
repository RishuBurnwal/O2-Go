import { Plus, ShoppingCart, X } from "lucide-react";
import { useCart } from "./cart";

/**
 * Small notification shown when a shopper adds a product that is already in the
 * cart: they can add another unit (which reopens the attachments step) or jump
 * straight to the cart.
 */
export function DuplicatePrompt() {
  const { dupPrompt, confirmAddMore, continueToCartFromDup, dismissDup } = useCart();
  if (!dupPrompt) return null;

  const { product } = dupPrompt;

  return (
    <div
      className="fixed inset-x-0 bottom-4 z-[75] flex justify-center px-4 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:justify-end"
      role="status"
      aria-live="polite"
    >
      <div className="card-soft w-full max-w-sm animate-pop p-4 shadow-lift">
        <div className="flex items-start gap-3">
          <img
            src={product.image}
            alt=""
            className="size-12 shrink-0 rounded-lg bg-canvas object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-navy">Already in your cart</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              <span className="font-semibold text-navy">{product.name}</span> is already in your
              cart. Add another or continue to your cart?
            </p>
          </div>
          <button
            type="button"
            onClick={dismissDup}
            aria-label="Dismiss notification"
            className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-canvas"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={confirmAddMore}
            className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" /> Add more
          </button>
          <button
            type="button"
            onClick={continueToCartFromDup}
            className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-primary/25 text-sm font-semibold text-primary hover:border-primary"
          >
            <ShoppingCart className="size-4" /> Continue to cart
          </button>
        </div>
      </div>
    </div>
  );
}
