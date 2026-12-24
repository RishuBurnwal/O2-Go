// Runtime storefront catalog.
//
// The arrays below are seeded from generated data so the site still renders
// offline / before hydration, then replaced in place by `applyCatalog()` once
// `/api/catalog` responds. Everything is mutated in place so existing imports
// (`import { products } from "@/lib/catalog"`) stay live.
import { useSyncExternalStore } from "react";
import { productSeeds, type BatteryOption } from "./products";
import { generatedAccessories } from "./generated-accessories";

const flatlay = { url: "/images/accessories-flatlay.jpg" };
const airport = { url: "/images/airport-travel.jpg" };
const homeLiving = { url: "/images/home-living.jpg" };

export const store = {
  name: "O2 Go",
  phone: "(888) 564-6907",
  phoneHref: "tel:+18885646907",
  email: "support@o2go.com",
  hours: ["Mon – Fri: 9am – 6pm EST", "Sat: 10am – 2pm EST"],
  address: "701 N. Brand Blvd, Suite 200, Glendale, CA 91203",
  seoTitleSuffix: "O2 Go",
  seoDescription: "",
  // Manual bank-transfer details shown at checkout. Update these with your real
  // business account before accepting live transfers.
  bank: {
    accountName: "O2 Go Medical Supplies LLC",
    bankName: "First National Commerce Bank",
    accountNumber: "4059 1783 2260",
    routingNumber: "021000021",
    accountType: "Business Checking",
    referenceNote: "Include your Order ID as the transfer memo/reference.",
  },
};

export type Product = {
  slug: string;
  name: string;
  fullName: string;
  model: string;
  brand: string;
  type: "Portable" | "Home" | "Accessory";
  price: number;
  image: string;
  gallery: string[];
  tagline: string;
  description: string;
  seoTitle?: string;
  seoDescription?: string;
  listPrice?: number | null;
  salePrice?: number | null;
  onSale?: boolean;
  compareAtPrice?: number | null;
  stockStatus?: string;
  purchaseLimit?: number | null;
  indexStatus?: string;
  canonicalPolicy?: string;
  inventoryBehavior?: string;
  gtin?: string;
  mpn?: string;
  weight: number;
  settings: string;
  maxSetting: number;
  battery: string;
  batteryHours: number;
  warranty: string;
  noise: string;
  faa: boolean;
  sku: string;
  rating: number;
  reviewCount: number;
  included: string[];
  bestFor: string[];
  dimensions: string;
  accessories: string[];
  batteryOptions: BatteryOption[];
  delivery: string;
  badge?: string;
};

const badges: Record<string, string> = {
  "inogen-rove-6": "Best Seller",
  "oxygo-next-ng": "New",
  "caire-freestyle-comfort": "Longest Battery",
};

const stripHtml = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const shortName = (name: string) => name.replace(/\s+Portable Oxygen Concentrator.*$/i, "").trim();

const fitsFor = (slug: string) =>
  generatedAccessories.filter((a) => a.fits.includes(slug)).map((a) => a.id);

const brandLabels: Record<string, string> = {
  inogen: "Inogen",
  oxygo: "OxyGo",
  caire: "CAIRE",
  philips: "Philips Respironics",
  arya: "ARYA",
};

const modelFromName = (name: string, brand: string) => {
  const brandLabel = brandLabels[brand] ?? brand;
  const cleanName = name.replace(/[®™]/g, "").replace(/\s+/g, " ").trim();
  return cleanName.toLowerCase().startsWith(brandLabel.toLowerCase())
    ? cleanName.slice(brandLabel.length).trim()
    : cleanName;
};

const normalizeBattery = (battery: string) =>
  /^\d+(\.\d+)?\s*(hour|hr|minute|min)\b/i.test(battery) ? `Up to ${battery}` : battery;

export const products: Product[] = productSeeds.map((seed) => {
  const name = shortName(seed.name);
  return {
    slug: seed.slug,
    name,
    fullName: seed.name,
    model: modelFromName(name, seed.brand),
    brand: seed.brand,
    type: seed.type,
    price: seed.price,
    image: seed.image,
    gallery: seed.gallery,
    tagline: seed.tagline,
    description: stripHtml(seed.short) || seed.tagline,
    weight: seed.weight,
    settings: seed.settings,
    maxSetting: seed.maxSetting,
    battery: normalizeBattery(seed.battery),
    batteryHours: seed.batteryHours,
    warranty: seed.warranty,
    noise: seed.noise,
    faa: seed.faa,
    sku: seed.sku,
    rating: 5,
    reviewCount: [42, 11, 18, 9, 24, 23, 12, 34, 27][productSeeds.indexOf(seed)] ?? 12,
    included: seed.included,
    bestFor: seed.bestFor,
    dimensions: seed.dimensions,
    accessories: fitsFor(seed.slug),
    batteryOptions: seed.batteryOptions,
    delivery: seed.delivery,
    ...(badges[seed.slug] ? { badge: badges[seed.slug] } : {}),
  };
});

export const productBySlug = (slug: string) => products.find((p) => p.slug === slug);

export type Accessory = {
  id: string;
  name: string;
  price: number;
  image: string;
  note: string;
  /** Products this attachment is compatible with. */
  fits: string[];
  /** True when the item already ships inside every compatible product box. */
  included?: boolean;
};

export const accessories: Accessory[] = generatedAccessories;

export const accessoryById = (id: string) => accessories.find((a) => a.id === id);

/** Union: every attachment that fits at least one of the given products. */
export function accessoriesFor(slugs: string[]) {
  return accessories.filter((a) => slugs.some((slug) => a.fits.includes(slug)));
}

/**
 * Accessories that are genuinely already inside the box, matched by name so the
 * box-content wording (e.g. "Carry bag", "Nasal cannula") maps onto real ids.
 */
const BOX_RULES: { box: RegExp; name: RegExp }[] = [
  { box: /cannula|tubing/, name: /cannula/i },
  {
    box: /ac power|power supply|wall charger|charging cable/,
    name: /ac power|power supply|wall charger/i,
  },
  {
    box: /\bdc\b|car charger|power cable|power cord|mobile power/,
    name: /\bdc\b|car \/|power cord|power cable/i,
  },
  { box: /filter/, name: /filter/i },
  {
    box: /carry bag|backpack|carrying case|carry strap/,
    name: /carry bag|backpack|carry strap|protective bag/i,
  },
];

/** Items already inside the box for the products in the cart, expressed as attachment ids. */
function includedAttachmentIds(slugs: string[]) {
  const ids = new Set<string>();
  for (const p of products) {
    if (!slugs.includes(p.slug)) continue;
    const box = p.included.join(" ").toLowerCase();
    for (const rule of BOX_RULES) {
      if (!rule.box.test(box)) continue;
      for (const a of accessories) if (rule.name.test(a.name)) ids.add(a.id);
    }
  }
  return ids;
}

/**
 * Union of every attachment that fits the cart, minus anything already inside the
 * box. When `ownedIds` is passed, items already in the cart are removed as well —
 * that is what the cart upsell wants. The attachments dialog passes no ids so a
 * repeated "Add more" still shows the full compatible list instead of an empty
 * dialog.
 */
export function attachmentOptions(cartSlugs: string[], ownedIds: string[] = []) {
  const included = includedAttachmentIds(cartSlugs);
  return accessoriesFor(cartSlugs).filter(
    (a) => !a.included && !included.has(a.id) && !ownedIds.includes(a.id),
  );
}

export type Brand = {
  slug: string;
  name: string;
  line: string;
  about: string;
  founded: string;
  flagship: string;
};
export const brands: Brand[] = [
  {
    slug: "inogen",
    name: "Inogen",
    line: "Lightweight, reliable and engineered for life on the go.",
    about:
      "Inogen pioneered the modern portable oxygen concentrator, focused on light weight, quiet operation and long battery life for active users.",
    founded: "2001",
    flagship: "Rove 6",
  },
  {
    slug: "oxygo",
    name: "OxyGo",
    line: "Powerful performance and comfort you can count on.",
    about:
      "OxyGo builds compact pulse-dose concentrators designed around comfort, simple controls and easy travel.",
    founded: "2015",
    flagship: "NEXT NG",
  },
  {
    slug: "caire",
    name: "CAIRE",
    line: "Innovative oxygen solutions designed for freedom.",
    about:
      "CAIRE offers one of the widest ranges of portable and home concentrators, known for ergonomic design and long runtimes.",
    founded: "1965",
    flagship: "FreeStyle Comfort",
  },
  {
    slug: "philips",
    name: "Philips Respironics",
    line: "Advanced technology for your breathing confidence.",
    about:
      "Philips Respironics delivers dependable oxygen therapy equipment trusted by clinicians.",
    founded: "1976",
    flagship: "SimplyGo Mini",
  },
  {
    slug: "arya",
    name: "ARYA",
    line: "Affordable, efficient and built for everyday independence.",
    about:
      "ARYA focuses on value — dependable portable oxygen with simple controls at an accessible price.",
    founded: "2018",
    flagship: "ARYA Go",
  },
];

export const brandName = (slug: string) => brands.find((b) => b.slug === slug)?.name ?? slug;

export type Post = {
  slug: string;
  title: string;
  category: string;
  date: string;
  read: string;
  image: string;
  excerpt: string;
  body?: string;
  seoTitle?: string;
  seoDescription?: string;
};
export const posts: Post[] = [
  {
    slug: "what-is-a-portable-oxygen-concentrator",
    title: "What Is a Portable Oxygen Concentrator?",
    category: "Oxygen Concentrators",
    date: "May 14, 2026",
    read: "6 min read",
    image: homeLiving.url,
    excerpt: "How a POC works, who it's for, and how it compares to an oxygen tank.",
  },
  {
    slug: "flying-with-a-poc",
    title: "Can You Travel on a Plane With a POC?",
    category: "Travel & Lifestyle",
    date: "May 2, 2026",
    read: "5 min read",
    image: airport.url,
    excerpt: "FAA rules, battery planning and a pre-flight checklist for stress-free trips.",
  },
  {
    slug: "poc-battery-life",
    title: "How Long Do POC Batteries Last?",
    category: "Using Your POC",
    date: "Apr 25, 2026",
    read: "4 min read",
    image: flatlay.url,
    excerpt: "Real-world runtimes, settings that drain power, and when to add a second battery.",
  },
];

export type Faq = { id?: number; productSlug?: string | null; q: string; a: string };

export const faqs: Faq[] = [
  {
    q: "Do I need a prescription to order?",
    a: "Yes. Oxygen concentrators are prescription medical devices in the USA. You can place your order first and send your prescription afterwards — we'll help you every step.",
  },
  {
    q: "How do I submit my prescription?",
    a: "Upload it at checkout, email it to us, or ask your doctor's office to fax it. Our team confirms receipt within one business day.",
  },
  {
    q: "How long does verification take?",
    a: "Most prescriptions are verified within 1–2 business days once received.",
  },
  {
    q: "When will my order ship?",
    a: "In-stock orders ship within 1 business day after prescription verification.",
  },
  {
    q: "Can someone help me compare products?",
    a: "Absolutely. Call our oxygen specialists and we'll match a device to your flow needs, lifestyle and budget.",
  },
  {
    q: "Are these devices FAA approved?",
    a: "Most portable models we carry are FAA-compliant for air travel. Each product page shows its status.",
  },
];

export type Review = {
  productSlug?: string | null;
  name: string;
  city: string;
  title: string;
  body: string;
  date: string;
  rating?: number;
  verified?: boolean;
};

// Three rows of three, US reviewers, Trustpilot-style verified feedback.
export const reviews: Review[] = [
  {
    name: "Deborah M.",
    city: "Tampa, FL",
    title: "Light enough to take everywhere",
    body: "My Rove 4 goes with me to church, the store and my granddaughter's soccer games. The battery lasts all morning.",
    date: "2 days ago",
    verified: true,
  },
  {
    name: "Robert K.",
    city: "Phoenix, AZ",
    title: "Fast delivery and honest advice",
    body: "A specialist called me back in ten minutes and helped me pick the right unit for my flow setting. No pressure at all.",
    date: "5 days ago",
    verified: true,
  },
  {
    name: "Linda S.",
    city: "Columbus, OH",
    title: "Quieter than I expected",
    body: "I was worried about noise at night. This unit is quieter than my refrigerator and I sleep through the night.",
    date: "1 week ago",
    verified: true,
  },
  {
    name: "James P.",
    city: "Denver, CO",
    title: "Flew with it, no problems",
    body: "I carried it on two flights with the extra battery. Airport staff knew the model and the paperwork was simple.",
    date: "1 week ago",
    verified: true,
  },
  {
    name: "Patricia W.",
    city: "Charlotte, NC",
    title: "Great for my mom",
    body: "My mother is 82 and she learned the buttons in one afternoon. The carry bag makes it easy for her to move around.",
    date: "2 weeks ago",
    verified: true,
  },
  {
    name: "Michael T.",
    city: "Sacramento, CA",
    title: "Prescription help was easy",
    body: "They walked me through the prescription upload and checked it the next morning. Shipping was free and quick.",
    date: "2 weeks ago",
    verified: true,
  },
  {
    name: "Barbara H.",
    city: "Nashville, TN",
    title: "Good value for the price",
    body: "I compared four models on this site and picked the ARYA Go. It does everything I need for daily walks.",
    date: "3 weeks ago",
    verified: true,
  },
  {
    name: "William D.",
    city: "Pittsburgh, PA",
    title: "Customer service that cares",
    body: "They replaced a faulty cable without questions and sent a new one in two days. That is why I stay with them.",
    date: "3 weeks ago",
    verified: true,
  },
  {
    name: "Nancy R.",
    city: "Las Vegas, NV",
    title: "Perfect for travel",
    body: "One charge got me through a full day of sightseeing. The backpack leaves my hands free for my camera.",
    date: "1 month ago",
    verified: true,
  },
];

export const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/* -------------------------------------------------------------------------- */
/*                         DB-driven runtime hydration                        */
/* -------------------------------------------------------------------------- */

type CatalogPayload = {
  products?: Record<string, unknown>[];
  accessories?: Record<string, unknown>[];
  brands?: Record<string, unknown>[];
  posts?: Record<string, unknown>[];
  faqs?: Record<string, unknown>[];
  reviews?: Record<string, unknown>[];
  settings?: Record<string, unknown>;
};

const s = (v: unknown, fallback = "") =>
  typeof v === "string" ? v : typeof v === "number" ? String(v) : fallback;
const n = (v: unknown, fallback = 0) => {
  const num = typeof v === "number" ? v : Number(v);
  return Number.isFinite(num) ? num : fallback;
};
const arr = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
const strList = (v: unknown): string[] =>
  arr(v)
    .map((x) => s(x))
    .filter(Boolean);

let version = 0;
const listeners = new Set<() => void>();

export const catalogVersion = () => version;
export function subscribeCatalog(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Re-render the calling component whenever the DB catalog is applied. */
export function useCatalogVersion(): number {
  return useSyncExternalStore(subscribeCatalog, catalogVersion, catalogVersion);
}

function replaceInPlace<T>(target: T[], next: T[]) {
  target.splice(0, target.length, ...next);
}

export function applyCatalog(payload: CatalogPayload) {
  const apiProducts = arr(payload.products);
  if (apiProducts.length > 0) {
    const nextProducts: Product[] = apiProducts.map((raw) => {
      const slug = s(raw["slug"]);
      const seed = productBySlug(slug);
      const fullName = s(raw["name"]);
      const name = shortName(fullName);
      const brand = s(raw["brand"]);
      const batteryOptions = arr(raw["batteryOptions"]).map((o) => {
        const opt = (o ?? {}) as Record<string, unknown>;
        return {
          id: s(opt["id"]),
          label: s(opt["label"]),
          price: n(opt["effectivePrice"], n(opt["price"])),
        };
      });
      const accessoryIds = strList(raw["accessoryIds"]);
      const typeRaw = s(raw["type"]);
      const type = (typeRaw === "Home" || typeRaw === "Accessory" ? typeRaw : "Portable") as Product["type"];
      return {
        slug,
        name,
        fullName,
        model: seed?.model ?? modelFromName(name, brand),
        brand,
        type,
        price: n(raw["effectivePrice"], n(raw["price"])),
        listPrice: raw["listPrice"] == null ? null : n(raw["listPrice"]),
        salePrice: raw["salePrice"] == null ? null : n(raw["salePrice"]),
        onSale: raw["onSale"] === true,
        compareAtPrice: (() => {
          const eff = n(raw["effectivePrice"], n(raw["price"]));
          const base = n(raw["price"]);
          const list = raw["listPrice"] == null ? 0 : n(raw["listPrice"]);
          const was = raw["onSale"] === true ? Math.max(base, list) : list;
          return was > eff ? was : null;
        })(),
        stockStatus: s(raw["stockStatus"], "available"),
        purchaseLimit: raw["purchaseLimit"] == null ? null : n(raw["purchaseLimit"]),
        indexStatus: s(raw["indexStatus"], "index"),
        canonicalPolicy: s(raw["canonicalPolicy"], "self"),
        inventoryBehavior: s(raw["inventoryBehavior"], "supplier_on_demand"),
        gtin: s(raw["gtin"]),
        mpn: s(raw["mpn"]),
        image: s(raw["image"]),
        gallery: strList(raw["gallery"]),
        tagline: s(raw["tagline"]),
        description:
          stripHtml(s(raw["description"])) ||
          stripHtml(s(raw["short"])) ||
          s(raw["tagline"]),
        seoTitle: s(raw["seoTitle"]),
        seoDescription: s(raw["seoDescription"]),
        weight: n(raw["weight"]),
        settings: s(raw["settings"]),
        maxSetting: n(raw["maxSetting"]),
        battery: normalizeBattery(s(raw["battery"])),
        batteryHours: n(raw["batteryHours"]),
        warranty: s(raw["warranty"]),
        noise: s(raw["noise"]),
        faa: raw["faa"] === true,
        sku: s(raw["sku"]),
        rating: seed?.rating ?? 5,
        reviewCount: seed?.reviewCount ?? 12,
        included: strList(raw["included"]),
        bestFor: strList(raw["bestFor"]),
        dimensions: s(raw["dimensions"]),
        accessories: accessoryIds.length > 0 ? accessoryIds : (seed?.accessories ?? []),
        batteryOptions:
          batteryOptions.length > 0
            ? batteryOptions
            : (seed?.batteryOptions ?? [
                { id: "standard", label: "Standard Battery", price: n(raw["effectivePrice"], n(raw["price"])) },
              ]),
        delivery: s(raw["delivery"]),
        ...(seed?.badge ? { badge: seed.badge } : {}),
      };
    });
    replaceInPlace(products, nextProducts);
  }

  const apiAccessories = arr(payload.accessories);
  if (apiAccessories.length > 0) {
    replaceInPlace(
      accessories,
      apiAccessories.map((raw) => ({
        id: s(raw["id"]),
        name: s(raw["name"]),
        price: n(raw["price"]),
        image: s(raw["image"]),
        note: s(raw["note"]),
        fits: strList(raw["fits"]),
        included: raw["included"] === true,
      })),
    );
  }

  const apiBrands = arr(payload.brands);
  if (apiBrands.length > 0) {
    replaceInPlace(
      brands,
      apiBrands.map((raw) => ({
        slug: s(raw["slug"]),
        name: s(raw["name"]),
        line: s(raw["line"]),
        about: s(raw["about"]),
        founded: s(raw["founded"]),
        flagship: s(raw["flagship"]),
      })),
    );
  }

  const apiPosts = arr(payload.posts);
  if (apiPosts.length > 0) {
    replaceInPlace(
      posts,
      apiPosts.map((raw) => ({
        slug: s(raw["slug"]),
        title: s(raw["title"]),
        category: s(raw["category"]),
        date: s(raw["date"]),
        read: s(raw["read"]),
        image: s(raw["image"]),
        excerpt: s(raw["excerpt"]),
        body: s(raw["body"]),
        seoTitle: s(raw["seoTitle"]),
        seoDescription: s(raw["seoDescription"]),
      })),
    );
  }

  const apiFaqs = arr(payload.faqs);
  if (apiFaqs.length > 0) {
    replaceInPlace(
      faqs,
      apiFaqs.map((raw) => ({
        id: n(raw["id"]),
        productSlug: raw["productSlug"] ? s(raw["productSlug"]) : null,
        q: s(raw["q"]),
        a: s(raw["a"]),
      })),
    );
  }

  const apiReviews = arr(payload.reviews);
  if (apiReviews.length > 0) {
    replaceInPlace(
      reviews,
      apiReviews.map((raw) => ({
        productSlug: raw["productSlug"] ? s(raw["productSlug"]) : null,
        name: s(raw["name"]),
        city: s(raw["city"]),
        title: s(raw["title"]),
        body: s(raw["body"]),
        date: s(raw["date"]),
        rating: n(raw["rating"], 5),
        verified: raw["verified"] === true,
      })),
    );
  }

  const settings = payload.settings ?? {};
  const seoDefaults = (settings["seo.defaults"] ?? {}) as Record<string, unknown>;
  if (typeof seoDefaults["titleSuffix"] === "string" && seoDefaults["titleSuffix"]) {
    store.seoTitleSuffix = seoDefaults["titleSuffix"];
  }
  if (typeof seoDefaults["description"] === "string") {
    store.seoDescription = seoDefaults["description"];
  }
  const contact = (settings["store.contact"] ?? {}) as Record<string, unknown>;
  if (typeof contact["phone"] === "string" && contact["phone"]) {
    store.phone = contact["phone"];
    store.phoneHref =
      typeof contact["phoneHref"] === "string" && contact["phoneHref"]
        ? contact["phoneHref"]
        : `tel:${contact["phone"].replace(/[^\d+]/g, "")}`;
  }
  if (typeof contact["email"] === "string" && contact["email"]) store.email = contact["email"];
  if (typeof contact["name"] === "string" && contact["name"]) store.name = contact["name"];
  if (typeof settings["store.address"] === "string" && settings["store.address"]) {
    store.address = settings["store.address"];
  }
  const hours = strList(settings["store.hours"]);
  if (hours.length > 0) replaceInPlace(store.hours, hours);
  const bank = (settings["store.bank"] ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(store.bank) as (keyof typeof store.bank)[]) {
    if (typeof bank[key] === "string" && bank[key]) store.bank[key] = bank[key] as string;
  }

  version += 1;
  listeners.forEach((listener) => listener());
}

let hydratePromise: Promise<void> | null = null;

/** Fetch `/api/catalog` once and apply it. Safe to call repeatedly. */
export function hydrateCatalog(): Promise<void> {
  if (hydratePromise) return hydratePromise;
  hydratePromise = fetch("/api/catalog")
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error("catalog"))))
    .then((data: CatalogPayload) => applyCatalog(data))
    .catch(() => {
      hydratePromise = null;
    });
  return hydratePromise;
}
