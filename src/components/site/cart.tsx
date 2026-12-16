import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Accessory, Product } from "@/lib/catalog";

export type CartLine = {
  key: string;
  kind: "product" | "accessory";
  slug?: string;
  accessoryId?: string;
  /** Selected battery upgrade id, resolved against Product.batteryOptions server-side. */
  batteryOptionId?: string;
  name: string;
  price: number;
  image: string;
  qty: number;
  meta?: string;
};

export type Delivery = { checked: boolean; ok: boolean; code: string; message: string } | null;

export type LocationType = "House" | "Apartment" | "Business" | "Hospital";

export type AddProductOpts = { batteryLabel?: string; batteryOptionId?: string; price?: number };

type CartCtx = {
  lines: CartLine[];
  count: number;
  total: number;
  cartSlugs: string[];
  ownedAccessoryIds: string[];
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addProduct: (p: Product, opts?: AddProductOpts) => boolean;
  /** Set when the shopper re-adds a product already in the cart. */
  dupPrompt: { product: Product; opts?: AddProductOpts } | null;
  /** "Add more" — adds the duplicate product again and reopens attachments. */
  confirmAddMore: () => void;
  /** "Continue to cart" — dismisses the prompt and opens the cart drawer. */
  continueToCartFromDup: () => void;
  dismissDup: () => void;
  addAccessory: (a: Accessory) => void;
  removeLine: (key: string) => void;
  setQty: (key: string, qty: number) => void;
  clear: () => void;
  addonsOpen: boolean;
  closeAddons: () => void;
  delivery: Delivery;
  checkDelivery: (code: string) => void;
  /** Delivery destination fields, persisted for the whole session so the drawer keeps them. */
  zip: string;
  setZip: (value: string) => void;
  deliveryDate: string;
  setDeliveryDate: (value: string) => void;
  locationType: LocationType;
  setLocationType: (value: LocationType) => void;
  giftMessage: string;
  setGiftMessage: (value: string) => void;
};

const Ctx = createContext<CartCtx | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [isOpen, setOpen] = useState(false);
  const [addonsOpen, setAddonsOpen] = useState(false);
  const [delivery, setDelivery] = useState<Delivery>(null);
  const [zip, setZipValue] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [locationType, setLocationType] = useState<LocationType>("House");
  const [giftMessage, setGiftMessageValue] = useState("");

  const setZip = useCallback((value: string) => {
    const clean = value.replace(/\D/g, "").slice(0, 5);
    setZipValue(clean);
    // Editing the field invalidates the previous answer, so a stale "free delivery"
    // note can never sit next to a half-typed ZIP.
    setDelivery((current) => (current && current.code === clean ? current : null));
  }, []);

  const setGiftMessage = useCallback((value: string) => {
    setGiftMessageValue(value.slice(0, 200));
  }, []);

  const [dupPrompt, setDupPrompt] = useState<{ product: Product; opts?: AddProductOpts } | null>(
    null,
  );
  const linesRef = useRef(lines);
  linesRef.current = lines;

  const insertProduct = useCallback((p: Product, opts?: AddProductOpts) => {
    const key = `${p.slug}|${opts?.batteryLabel ?? "standard"}`;
    setLines((current) => {
      const found = current.find((l) => l.key === key);
      if (found)
        return current.map((l) => (l.key === key ? { ...l, qty: Math.min(9, l.qty + 1) } : l));
      const line: CartLine = {
        key,
        kind: "product",
        slug: p.slug,
        name: p.name,
        price: opts?.price ?? p.price,
        image: p.image,
        qty: 1,
      };
      if (opts?.batteryLabel) line.meta = opts.batteryLabel;
      if (opts?.batteryOptionId) line.batteryOptionId = opts.batteryOptionId;
      return [...current, line];
    });
  }, []);

  const addProduct = useCallback(
    (p: Product, opts?: AddProductOpts) => {
      const key = `${p.slug}|${opts?.batteryLabel ?? "standard"}`;
      // Re-adding something already in the cart asks first instead of silently bumping qty.
      if (linesRef.current.some((l) => l.key === key)) {
        setDupPrompt({ product: p, ...(opts ? { opts } : {}) });
        return false;
      }
      insertProduct(p, opts);
      setAddonsOpen(true);
      return true;
    },
    [insertProduct],
  );

  const confirmAddMore = useCallback(() => {
    if (!dupPrompt) return;
    insertProduct(dupPrompt.product, dupPrompt.opts);
    setDupPrompt(null);
    setAddonsOpen(true);
  }, [dupPrompt, insertProduct]);

  const continueToCartFromDup = useCallback(() => {
    setDupPrompt(null);
    setOpen(true);
  }, []);

  const dismissDup = useCallback(() => setDupPrompt(null), []);

  const addAccessory = useCallback((a: Accessory) => {
    setLines((current) => {
      const key = `addon|${a.id}`;
      const found = current.find((l) => l.key === key);
      if (found)
        return current.map((l) => (l.key === key ? { ...l, qty: Math.min(9, l.qty + 1) } : l));
      return [
        ...current,
        {
          key,
          kind: "accessory",
          accessoryId: a.id,
          name: a.name,
          price: a.price,
          image: a.image,
          qty: 1,
        },
      ];
    });
  }, []);

  const removeLine = useCallback((key: string) => {
    setLines((current) => current.filter((l) => l.key !== key));
  }, []);

  const setQty = useCallback((key: string, qty: number) => {
    setLines((current) =>
      current.map((l) => (l.key === key ? { ...l, qty: Math.max(1, Math.min(9, qty)) } : l)),
    );
  }, []);

  const cartSlugs = useMemo(
    () => [...new Set(lines.filter((l) => l.kind === "product" && l.slug).map((l) => l.slug!))],
    [lines],
  );
  const ownedAccessoryIds = useMemo(
    () => lines.filter((l) => l.kind === "accessory" && l.accessoryId).map((l) => l.accessoryId!),
    [lines],
  );
  const count = useMemo(() => lines.reduce((sum, l) => sum + l.qty, 0), [lines]);
  const total = useMemo(() => lines.reduce((sum, l) => sum + l.qty * l.price, 0), [lines]);

  const checkDelivery = useCallback((code: string) => {
    const digits = code.replace(/\D/g, "");
    // The field itself only holds 5 digits, so anything longer is a bad paste or a
    // mistyped value and must not be answered with a delivery promise.
    if (digits.length !== 5) {
      setZipValue(digits.slice(0, 5));
      setDelivery({
        checked: true,
        ok: false,
        code: digits,
        message: "Enter a 5-digit ZIP code (for example 91203).",
      });
      return;
    }
    setZipValue(digits);
    if (digits === "10001") {
      setDelivery({
        checked: true,
        ok: true,
        code: digits,
        message:
          "Free delivery to New York, NY 10001. Order today for delivery in 2–3 business days.",
      });
      return;
    }
    setDelivery({
      checked: true,
      ok: true,
      code: digits,
      message: `Free delivery available to ${digits} in 3–5 business days.`,
    });
  }, []);

  const value: CartCtx = {
    lines,
    count,
    total,
    cartSlugs,
    ownedAccessoryIds,
    isOpen,
    openCart: () => setOpen(true),
    closeCart: () => setOpen(false),
    addProduct,
    dupPrompt,
    confirmAddMore,
    continueToCartFromDup,
    dismissDup,
    addAccessory,
    removeLine,
    setQty,
    clear: () => {
      setLines([]);
      setDelivery(null);
      setDeliveryDate("");
      setGiftMessageValue("");
    },
    addonsOpen,
    closeAddons: () => setAddonsOpen(false),
    delivery,
    checkDelivery,
    zip,
    setZip,
    deliveryDate,
    setDeliveryDate,
    locationType,
    setLocationType,
    giftMessage,
    setGiftMessage,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useCart = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
};
