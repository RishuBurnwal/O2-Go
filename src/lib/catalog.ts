import { productSeeds, type BatteryOption } from "./products";

const flatlay = { url: "/images/accessories-flatlay.jpg" };
const hiker = { url: "/images/hiker-backpack.jpg" };
const airport = { url: "/images/airport-travel.jpg" };
const homeLiving = { url: "/images/home-living.jpg" };

export const store = {
  name: "O2 Go",
  phone: "(888) 564-6907",
  phoneHref: "tel:+18885646907",
  email: "support@o2go.com",
  hours: ["Mon – Fri: 9am – 6pm EST", "Sat: 10am – 2pm EST"],
  address: "701 N. Brand Blvd, Suite 200, Glendale, CA 91203",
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

const stripHtml = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const shortName = (name: string) => name.replace(/\s+Portable Oxygen Concentrator.*$/i, "").trim();

const accessoryIds = ["spare-battery", "carry-backpack", "filter-kit", "cannula", "dc-cable", "ac-power"];

export const products: Product[] = productSeeds.map((seed) => {
  const name = shortName(seed.name);
  const brandLabel = { inogen: "Inogen", oxygo: "OxyGo", caire: "CAIRE", philips: "Philips Respironics", arya: "ARYA" }[seed.brand] ?? seed.brand;
  const cleanName = name.replace(/[®™]/g, "").replace(/\s+/g, " ").trim();
  const model = cleanName.toLowerCase().startsWith(brandLabel.toLowerCase())
    ? cleanName.slice(brandLabel.length).trim()
    : cleanName;
  return {
    slug: seed.slug,
    name,
    fullName: seed.name,
    model,
    brand: seed.brand,
    type: "Portable",
    price: seed.price,
    image: seed.image,
    gallery: seed.gallery,
    tagline: seed.tagline,
    description: stripHtml(seed.short) || seed.tagline,
    weight: seed.weight,
    settings: seed.settings,
    maxSetting: seed.maxSetting,
    battery: /^\d/.test(seed.battery) ? `Up to ${seed.battery}` : seed.battery,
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
    accessories: accessoryIds,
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

const allSlugs = products.map((p) => p.slug);

export const accessories: Accessory[] = [
  { id: "spare-battery", name: "Spare Lithium Battery", price: 295, image: flatlay.url, note: "Doubles your time away from power.", fits: allSlugs },
  { id: "carry-backpack", name: "Hands-Free Carry Backpack", price: 99, image: hiker.url, note: "Padded straps and a secure device pocket.", fits: allSlugs },
  { id: "filter-kit", name: "Replacement Filter Kit", price: 39, image: flatlay.url, note: "Fresh intake and output filters.", fits: allSlugs },
  { id: "cannula", name: "Nasal Cannula (3-pack)", price: 15, image: flatlay.url, note: "Soft, latex-free and comfortable.", fits: allSlugs, included: true },
  { id: "dc-cable", name: "DC Power Cable", price: 59, image: airport.url, note: "Charge from a car or boat outlet.", fits: allSlugs, included: true },
  { id: "ac-power", name: "Extra AC Power Supply", price: 89, image: homeLiving.url, note: "A second supply for home and travel.", fits: allSlugs, included: true },
];

export const accessoryById = (id: string) => accessories.find((a) => a.id === id);

/** Union: every attachment that fits at least one of the given products. */
export function accessoriesFor(slugs: string[]) {
  return accessories.filter((a) => slugs.some((slug) => a.fits.includes(slug)));
}

/** Items already inside the box for the products in the cart, expressed as attachment ids. */
function includedAttachmentIds(slugs: string[]) {
  const ids = new Set<string>();
  for (const p of products) {
    if (!slugs.includes(p.slug)) continue;
    const box = p.included.join(" ").toLowerCase();
    if (/cannula|tubing/.test(box)) ids.add("cannula");
    if (/\bac\b|power supply|charging cable/.test(box)) ids.add("ac-power");
    if (/\bdc\b|car charger|power cable|power cord/.test(box)) ids.add("dc-cable");
    if (/filter/.test(box)) ids.add("filter-kit");
  }
  return ids;
}

/**
 * Union of every attachment that fits the cart, intersected with what the shopper
 * does not own yet. Items already included in the box are treated as owned.
 */
export function attachmentOptions(cartSlugs: string[], ownedIds: string[]) {
  const included = includedAttachmentIds(cartSlugs);
  return accessoriesFor(cartSlugs).filter((a) => !a.included && !included.has(a.id) && !ownedIds.includes(a.id));
}

export type Brand = { slug: string; name: string; line: string; about: string; founded: string; flagship: string };
export const brands: Brand[] = [
  { slug: "inogen", name: "Inogen", line: "Lightweight, reliable and engineered for life on the go.", about: "Inogen pioneered the modern portable oxygen concentrator, focused on light weight, quiet operation and long battery life for active users.", founded: "2001", flagship: "Rove 6" },
  { slug: "oxygo", name: "OxyGo", line: "Powerful performance and comfort you can count on.", about: "OxyGo builds compact pulse-dose concentrators designed around comfort, simple controls and easy travel.", founded: "2015", flagship: "NEXT NG" },
  { slug: "caire", name: "CAIRE", line: "Innovative oxygen solutions designed for freedom.", about: "CAIRE offers one of the widest ranges of portable and home concentrators, known for ergonomic design and long runtimes.", founded: "1965", flagship: "FreeStyle Comfort" },
  { slug: "philips", name: "Philips Respironics", line: "Advanced technology for your breathing confidence.", about: "Philips Respironics delivers dependable oxygen therapy equipment trusted by clinicians.", founded: "1976", flagship: "SimplyGo Mini" },
  { slug: "arya", name: "ARYA", line: "Affordable, efficient and built for everyday independence.", about: "ARYA focuses on value — dependable portable oxygen with simple controls at an accessible price.", founded: "2018", flagship: "ARYA Go" },
];

export const brandName = (slug: string) => brands.find((b) => b.slug === slug)?.name ?? slug;

export type Post = { slug: string; title: string; category: string; date: string; read: string; image: string; excerpt: string };
export const posts: Post[] = [
  { slug: "what-is-a-portable-oxygen-concentrator", title: "What Is a Portable Oxygen Concentrator?", category: "Oxygen Concentrators", date: "May 14, 2026", read: "6 min read", image: homeLiving.url, excerpt: "How a POC works, who it's for, and how it compares to an oxygen tank." },
  { slug: "flying-with-a-poc", title: "Can You Travel on a Plane With a POC?", category: "Travel & Lifestyle", date: "May 2, 2026", read: "5 min read", image: airport.url, excerpt: "FAA rules, battery planning and a pre-flight checklist for stress-free trips." },
  { slug: "poc-battery-life", title: "How Long Do POC Batteries Last?", category: "Using Your POC", date: "Apr 25, 2026", read: "4 min read", image: flatlay.url, excerpt: "Real-world runtimes, settings that drain power, and when to add a second battery." },
];

export const faqs = [
  { q: "Do I need a prescription to order?", a: "Yes. Oxygen concentrators are prescription medical devices in the USA. You can place your order first and send your prescription afterwards — we'll help you every step." },
  { q: "How do I submit my prescription?", a: "Upload it at checkout, email it to us, or ask your doctor's office to fax it. Our team confirms receipt within one business day." },
  { q: "How long does verification take?", a: "Most prescriptions are verified within 1–2 business days once received." },
  { q: "When will my order ship?", a: "In-stock orders ship within 1 business day after prescription verification." },
  { q: "Can someone help me compare products?", a: "Absolutely. Call our oxygen specialists and we'll match a device to your flow needs, lifestyle and budget." },
  { q: "Are these devices FAA approved?", a: "Most portable models we carry are FAA-compliant for air travel. Each product page shows its status." },
];

export type Review = { name: string; city: string; title: string; body: string; date: string; verified?: boolean };

// Three rows of three, US reviewers, Trustpilot-style verified feedback.
export const reviews: Review[] = [
  { name: "Deborah M.", city: "Tampa, FL", title: "Light enough to take everywhere", body: "My Rove 4 goes with me to church, the store and my granddaughter's soccer games. The battery lasts all morning.", date: "2 days ago", verified: true },
  { name: "Robert K.", city: "Phoenix, AZ", title: "Fast delivery and honest advice", body: "A specialist called me back in ten minutes and helped me pick the right unit for my flow setting. No pressure at all.", date: "5 days ago", verified: true },
  { name: "Linda S.", city: "Columbus, OH", title: "Quieter than I expected", body: "I was worried about noise at night. This unit is quieter than my refrigerator and I sleep through the night.", date: "1 week ago", verified: true },
  { name: "James P.", city: "Denver, CO", title: "Flew with it, no problems", body: "I carried it on two flights with the extra battery. Airport staff knew the model and the paperwork was simple.", date: "1 week ago", verified: true },
  { name: "Patricia W.", city: "Charlotte, NC", title: "Great for my mom", body: "My mother is 82 and she learned the buttons in one afternoon. The carry bag makes it easy for her to move around.", date: "2 weeks ago", verified: true },
  { name: "Michael T.", city: "Sacramento, CA", title: "Prescription help was easy", body: "They walked me through the prescription upload and checked it the next morning. Shipping was free and quick.", date: "2 weeks ago", verified: true },
  { name: "Barbara H.", city: "Nashville, TN", title: "Good value for the price", body: "I compared four models on this site and picked the ARYA Go. It does everything I need for daily walks.", date: "3 weeks ago", verified: true },
  { name: "William D.", city: "Pittsburgh, PA", title: "Customer service that cares", body: "They replaced a faulty cable without questions and sent a new one in two days. That is why I stay with them.", date: "3 weeks ago", verified: true },
  { name: "Nancy R.", city: "Las Vegas, NV", title: "Perfect for travel", body: "One charge got me through a full day of sightseeing. The backpack leaves my hands free for my camera.", date: "1 month ago", verified: true },
];

export const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
