import { useMemo, useRef } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Gift,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { attachmentOptions, money, useCatalogVersion } from "@/lib/catalog";
import { useCart, type LocationType } from "./cart";
import { cn } from "@/lib/utils";
import { useDialogA11y } from "./useDialogA11y";
import { DateField } from "./DateField";

const LOCATION_TYPES: LocationType[] = ["House", "Apartment", "Business", "Hospital"];

const todayISO = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

export function CartDrawer() {
  useCatalogVersion();
  const {
    isOpen,
    closeCart,
    lines,
    total,
    count,
    setQty,
    removeLine,
    delivery,
    checkDelivery,
    cartSlugs,
    ownedAccessoryIds,
    addAccessory,
    zip,
    setZip,
    deliveryDate,
    setDeliveryDate,
    locationType,
    setLocationType,
    giftMessage,
    setGiftMessage,
  } = useCart();
  const navigate = useNavigate();
  const dialogRef = useDialogA11y(isOpen, closeCart);
  const today = useMemo(todayISO, []);
  // A fast text selection can end on the backdrop; only close when the press
  // started on the backdrop itself, otherwise typing/selecting would slam the
  // drawer shut (the reported cart-close glitch).
  const downOnBackdrop = useRef(false);
  if (!isOpen) return null;

  const upsell = lines.length > 0 ? attachmentOptions(cartSlugs, ownedAccessoryIds) : [];

  const handleCheckout = () => {
    closeCart();
    navigate({ to: "/checkout" });
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex justify-end bg-navy/50 animate-fade-in"
      onMouseDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (downOnBackdrop.current && e.target === e.currentTarget) closeCart();
      }}
    >
      <aside
        ref={dialogRef}
        tabIndex={-1}
        className="flex h-full max-h-dvh w-full max-w-md flex-col bg-background shadow-lift animate-slide-left outline-none"
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border p-4 sm:p-5">
          <h2 className="flex min-w-0 items-center gap-2 text-lg font-extrabold text-navy">
            <ShoppingBag className="size-5 shrink-0 text-primary" /> Your cart{" "}
            <span className="text-muted-foreground">({count})</span>
          </h2>
          <button
            onClick={closeCart}
            aria-label="Close cart"
            className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-canvas"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {lines.length === 0 ? (
            <div className="mt-16 text-center">
              <ShoppingBag className="mx-auto size-10 text-muted-foreground" />
              <p className="mt-3 font-semibold text-navy">Your cart is empty</p>
              <Link
                to="/shop"
                onClick={closeCart}
                className="mt-4 inline-flex h-11 items-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground"
              >
                Shop concentrators
              </Link>
            </div>
          ) : (
            <>
              <ul className="space-y-4">
                {lines.map((l) => (
                  <li key={l.key} className="flex gap-3 border-b border-border pb-4">
                    <img
                      src={l.image}
                      alt=""
                      className="size-20 shrink-0 rounded-xl bg-canvas object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold leading-snug text-navy">{l.name}</p>
                      {l.meta && <p className="text-xs text-muted-foreground">{l.meta}</p>}
                      <p className="mt-1 font-bold tabular-nums text-navy">{money(l.price)}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="flex items-center rounded-lg border border-border">
                          <button
                            aria-label="Decrease quantity"
                            onClick={() => setQty(l.key, l.qty - 1)}
                            className="grid size-8 place-items-center text-navy"
                          >
                            <Minus className="size-3.5" />
                          </button>
                          <span className="w-7 text-center text-sm font-semibold tabular-nums">
                            {l.qty}
                          </span>
                          <button
                            aria-label="Increase quantity"
                            onClick={() => setQty(l.key, l.qty + 1)}
                            className="grid size-8 place-items-center text-navy"
                          >
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                        <button
                          onClick={() => removeLine(l.key)}
                          aria-label={`Remove ${l.name}`}
                          className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-canvas hover:text-highlight"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              {upsell.length > 0 && (
                <section
                  aria-labelledby="upsell-title"
                  className="mt-5 rounded-xl border border-primary/20 bg-mint p-3"
                >
                  <h3
                    id="upsell-title"
                    className="flex items-center gap-2 text-sm font-bold text-navy"
                  >
                    <Sparkles className="size-4 text-primary" /> Suggested for you
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Extras that fit what is already in your cart but are not added yet.
                  </p>
                  <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                    {upsell.map((a) => (
                      <li
                        key={a.id}
                        className="flex items-center gap-3 rounded-lg border border-border bg-background p-2"
                      >
                        <img
                          src={a.image}
                          alt=""
                          className="size-11 shrink-0 rounded-md bg-canvas object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold leading-snug text-navy">
                            {a.name}
                          </p>
                          <p className="text-xs font-bold tabular-nums text-primary">
                            {money(a.price)}
                          </p>
                        </div>
                        <button
                          onClick={() => addAccessory(a)}
                          aria-label={`Add ${a.name} to cart`}
                          className="h-9 shrink-0 rounded-lg border-2 border-primary/30 px-3 text-sm font-semibold text-primary hover:border-primary"
                        >
                          Add
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section
                aria-labelledby="delivery-title"
                className="mt-5 rounded-xl border border-border bg-canvas p-4"
              >
                <h3
                  id="delivery-title"
                  className="flex items-center gap-2 text-sm font-bold text-navy"
                >
                  <Truck className="size-4 text-primary" /> Delivery destination
                </h3>
                <div className="mt-3 space-y-3">
                  <div>
                    <label htmlFor="cart-zip" className="text-sm font-semibold text-navy">
                      ZIP code
                    </label>
                    <div className="mt-1.5 flex gap-2">
                      <input
                        id="cart-zip"
                        value={zip}
                        onChange={(e) => setZip(e.target.value)}
                        inputMode="numeric"
                        autoComplete="postal-code"
                        maxLength={5}
                        placeholder="91203"
                        className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-navy outline-none focus:border-primary"
                      />
                      <button
                        onClick={() => checkDelivery(zip)}
                        className="h-11 shrink-0 rounded-xl border-2 border-primary/30 px-3 text-sm font-semibold text-primary hover:border-primary"
                      >
                        Check delivery
                      </button>
                    </div>
                    {delivery?.checked && (
                      <p
                        className={cn(
                          "mt-2 flex items-start gap-2 rounded-lg p-2.5 text-sm animate-fade-up",
                          delivery.ok
                            ? "bg-mint text-accent-foreground"
                            : "bg-background text-highlight",
                        )}
                      >
                        <Truck className="mt-0.5 size-4 shrink-0" />
                        {delivery.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="cart-date" className="text-sm font-semibold text-navy">
                      Delivery date
                    </label>
                    <DateField
                      id="cart-date"
                      label="Delivery date"
                      min={today}
                      value={deliveryDate}
                      onChange={setDeliveryDate}
                      className="mt-1.5"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cart-location"
                      className="flex items-center gap-1.5 text-sm font-semibold text-navy"
                    >
                      <MapPin className="size-3.5 text-primary" /> Location type
                    </label>
                    <select
                      id="cart-location"
                      value={locationType}
                      onChange={(e) => setLocationType(e.target.value as LocationType)}
                      className="mt-1.5 h-11 w-full rounded-xl border border-border bg-background px-3 text-navy outline-none focus:border-primary"
                    >
                      {LOCATION_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="cart-gift"
                      className="flex items-center gap-1.5 text-sm font-semibold text-navy"
                    >
                      <Gift className="size-3.5 text-primary" /> Gift or card message{" "}
                      <span className="font-normal text-muted-foreground">(optional)</span>
                    </label>
                    <textarea
                      id="cart-gift"
                      value={giftMessage}
                      onChange={(e) => setGiftMessage(e.target.value)}
                      maxLength={200}
                      rows={2}
                      placeholder="Add a note for the delivery card"
                      className="mt-1.5 w-full resize-y rounded-xl border border-border bg-background p-3 text-sm text-navy outline-none focus:border-primary"
                    />
                    <p className="mt-1 text-right text-xs tabular-nums text-muted-foreground">
                      {giftMessage.length}/200
                    </p>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>

        {lines.length > 0 && (
          <div className="shrink-0 border-t border-border bg-background p-4 shadow-[0_-8px_24px_-20px_oklch(0.25_0.08_262/0.5)] sm:p-5">
            <div className="flex items-center justify-between text-lg font-extrabold text-navy">
              <span>Subtotal</span>
              <span className="tabular-nums">{money(total)}</span>
            </div>
            <p className="text-sm text-muted-foreground">Free shipping · Prescription required</p>

            <button
              onClick={handleCheckout}
              className="mt-3 flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-success text-lg font-bold text-success-foreground hover:bg-success/90"
            >
              <ShieldCheck className="size-5" /> Checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
