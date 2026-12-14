import { useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  CircleCheck,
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
import { attachmentOptions, money } from "@/lib/catalog";
import { useCart, type LocationType } from "./cart";
import { cn } from "@/lib/utils";
import { useDialogA11y } from "./useDialogA11y";

const LOCATION_TYPES: LocationType[] = ["House", "Apartment", "Business", "Hospital"];

type Placed = {
  id: string;
  deliveryDate: string;
  zip: string;
  locationType: LocationType;
  giftMessage: string;
  total: number;
};

const todayISO = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

const formatDate = (iso: string) => {
  if (!iso) return "—";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

export function CartDrawer() {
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
    clear,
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
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [error, setError] = useState("");
  const zipRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const dialogRef = useDialogA11y(isOpen, closeCart);
  const today = useMemo(todayISO, []);
  if (!isOpen) return null;

  const upsell =
    !placed && lines.length > 0 ? attachmentOptions(cartSlugs, ownedAccessoryIds).slice(0, 2) : [];

  const handleCheckout = () => {
    if (!zip.trim()) {
      setError("Please enter the Zip Code and Delivery Date.");
      zipRef.current?.focus();
      return;
    }
    if (!deliveryDate) {
      setError("Please enter the Zip Code and Delivery Date.");
      dateRef.current?.focus();
      return;
    }
    setError("");
    setPlaced({
      id: `O2G-${Math.floor(100000 + Math.random() * 899999)}`,
      deliveryDate,
      zip,
      locationType,
      giftMessage: giftMessage.trim(),
      total,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex justify-end bg-navy/50 animate-fade-in"
      onClick={closeCart}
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
          {placed ? (
            <div className="animate-pop">
              <div className="text-center">
                <span className="mx-auto grid size-16 place-items-center rounded-full bg-mint text-success">
                  <CircleCheck className="size-8" />
                </span>
                <h3 className="mt-4 text-xl font-extrabold text-navy">Order request received</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Order <span className="font-semibold text-navy">{placed.id}</span>. A specialist
                  will email you the prescription upload link.
                </p>
              </div>

              <dl className="mt-5 space-y-2.5 rounded-xl border border-border bg-canvas p-4 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Delivery date</dt>
                  <dd className="text-right font-semibold text-navy">
                    {formatDate(placed.deliveryDate)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">ZIP code</dt>
                  <dd className="text-right font-semibold tabular-nums text-navy">{placed.zip}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Location type</dt>
                  <dd className="text-right font-semibold text-navy">{placed.locationType}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0 text-muted-foreground">Gift message</dt>
                  <dd className="max-w-[60%] break-words text-right font-semibold text-navy">
                    {placed.giftMessage || (
                      <span className="font-normal text-muted-foreground">No gift message</span>
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-border pt-2.5 text-base font-extrabold text-navy">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{money(placed.total)}</dd>
                </div>
              </dl>

              <button
                onClick={() => {
                  setPlaced(null);
                  setError("");
                  clear();
                  closeCart();
                }}
                className="mt-5 h-12 w-full rounded-xl bg-primary font-semibold text-primary-foreground"
              >
                Done
              </button>
            </div>
          ) : lines.length === 0 ? (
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
                    <Sparkles className="size-4 text-primary" /> Make it extra special
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Compatible extras that fit what is already in your cart.
                  </p>
                  <ul className="mt-2 space-y-2">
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
                        ref={zipRef}
                        id="cart-zip"
                        value={zip}
                        onChange={(e) => {
                          setZip(e.target.value);
                          setError("");
                        }}
                        inputMode="numeric"
                        autoComplete="postal-code"
                        maxLength={10}
                        placeholder="1004"
                        aria-invalid={error ? true : undefined}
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
                      Delivery date <span className="text-highlight">*</span>
                    </label>
                    <input
                      ref={dateRef}
                      id="cart-date"
                      type="date"
                      required
                      min={today}
                      value={deliveryDate}
                      onChange={(e) => {
                        setDeliveryDate(e.target.value);
                        setError("");
                      }}
                      aria-invalid={error && !deliveryDate ? true : undefined}
                      className="mt-1.5 h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-navy outline-none focus:border-primary"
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

        {!placed && lines.length > 0 && (
          <div className="shrink-0 border-t border-border bg-background p-4 shadow-[0_-8px_24px_-20px_oklch(0.25_0.08_262/0.5)] sm:p-5">
            <div className="flex items-center justify-between text-lg font-extrabold text-navy">
              <span>Subtotal</span>
              <span className="tabular-nums">{money(total)}</span>
            </div>
            <p className="text-sm text-muted-foreground">Free shipping · Prescription required</p>

            {error && (
              <p
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-lg bg-mint p-2.5 text-sm font-semibold text-highlight"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                {error}
              </p>
            )}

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
