// Seed the local SQLite database from OCS-Products-All.csv.
//
// Usage: node scripts/seed-db.ts
//
// This is the single CSV import step: products, battery options and
// accessories are written to `data/o2go.sqlite` (see O2GO_DB_PATH). The admin
// panel edits the database from then on; regenerate the static site catalog
// with `node scripts/export-catalog.ts`.
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  DB_NAME,
  ensureDefaultAdmin,
  saveAccessory,
  saveProduct,
  type AccessoryRow,
  type ProductRow,
} from "../src/lib/db.server.ts";

const root = process.cwd();

function csvPath(): string {
  const candidates = [
    path.join(root, "OCS-Products-All.csv"),
    path.join(root, ".monkeycode", "uploads", "OCS-Products-All__1_.csv"),
  ];
  for (const candidate of candidates) {
    try {
      readFileSync(candidate, { flag: "r" });
      return candidate;
    } catch {
      /* try next */
    }
  }
  throw new Error(`CSV not found. Looked in: ${candidates.join(", ")}`);
}

/* ------------------------------ CSV parsing ------------------------------ */

function parseCsv(text: string): Record<string, string>[] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const header = rows.shift() ?? [];
  return rows
    .filter((cells) => cells.some((cell) => cell !== ""))
    .map((cells) => {
      const record: Record<string, string> = {};
      header.forEach((key, index) => {
        record[key] = cells[index] ?? "";
      });
      return record;
    });
}

/* -------------------------------- helpers -------------------------------- */

function clean(html: string): string {
  let txt = (html || "").replace(/<!--[\s\S]*?-->/g, " ");
  txt = txt.replace(/<[^>]+>/g, " ");
  const replacements: [string, string][] = [
    ["&nbsp;", " "],
    ["&amp;", "&"],
    ["&reg;", "\u00ae"],
    ["&trade;", "\u2122"],
    ["&#8217;", "'"],
    ["&#8216;", "'"],
    ["&#8211;", "-"],
    ["&#8212;", "-"],
    ["&quot;", '"'],
  ];
  for (const [from, to] of replacements) txt = txt.split(from).join(to);
  return txt.replace(/\s+/g, " ").trim();
}

function moneyVal(raw: string): number | null {
  const s = (raw || "").trim().replace(/,/g, "").replace(/\$/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function slugify(raw: string): string {
  const s = (raw || "")
    .replace(/[\u00ae\u2122]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return s.replace(/-+/g, "-");
}

function parseHours(text: string): number {
  const lower = (text || "").toLowerCase();
  if (!lower) return 0;
  const h = lower.match(/(\d+(?:\.\d+)?)\s*(?:hours|hour|hrs|hr|h)\b/);
  const m = lower.match(/(\d+)\s*(?:minutes|minute|mins|min)\b/);
  let total = 0;
  if (h) total += Number(h[1]);
  if (m) total += Number(m[1]) / 60;
  return Math.round(total * 100) / 100;
}

/* --------------------------------- config -------------------------------- */

type Config = { slug: string; id: string; brand: string; type: "Portable" | "Home" };

const CONFIGS: Config[] = [
  { slug: "inogen-rove-6", id: "7188", brand: "inogen", type: "Portable" },
  { slug: "inogen-rove-4", id: "7195", brand: "inogen", type: "Portable" },
  { slug: "arya-mini", id: "7202", brand: "arya", type: "Portable" },
  { slug: "arya-q", id: "7208", brand: "arya", type: "Portable" },
  { slug: "arya-go", id: "7214", brand: "arya", type: "Portable" },
  { slug: "caire-freestyle-comfort", id: "7223", brand: "caire", type: "Portable" },
  { slug: "philips-simplygo-mini", id: "7231", brand: "philips", type: "Portable" },
  { slug: "oxygo-fit-plus", id: "7325", brand: "oxygo", type: "Portable" },
  { slug: "oxygo-next-ng", id: "7332", brand: "oxygo", type: "Portable" },
  { slug: "oxyhome-5l", id: "8681", brand: "oxygo", type: "Home" },
];

const FALLBACK: Record<string, { weight: number; dims: string }> = {
  "inogen-rove-6": { weight: 4.8, dims: "7.2 \u00d7 3.3 \u00d7 8.1 in" },
  "inogen-rove-4": { weight: 2.8, dims: "5.8 \u00d7 2.6 \u00d7 7.5 in" },
  "arya-mini": { weight: 3.3, dims: "6.2 \u00d7 3.4 \u00d7 6.7 in" },
  "arya-q": { weight: 4.8, dims: "8.6 \u00d7 3.5 \u00d7 8.4 in" },
  "arya-go": { weight: 5.0, dims: "7.3 \u00d7 3.1 \u00d7 10 in" },
  "caire-freestyle-comfort": { weight: 5.0, dims: "13.6 \u00d7 7.4 \u00d7 9.9 in" },
  "philips-simplygo-mini": { weight: 5.0, dims: "9.4 \u00d7 8.3 \u00d7 3.6 in" },
  "oxygo-fit-plus": { weight: 2.9, dims: "5.8 \u00d7 2.7 \u00d7 7.5 in" },
  "oxygo-next-ng": { weight: 4.8, dims: "7.2 \u00d7 3.3 \u00d7 8.1 in" },
  "oxyhome-5l": { weight: 33.0, dims: "13.5 \u00d7 9 \u00d7 22 in" },
};

const SLUG_MATCHERS: [RegExp, string][] = [
  [/OxyGo FIT Plus Accessories/i, "oxygo-fit-plus"],
  [/OxyGo NEXT Accessories/i, "oxygo-next-ng"],
  [/CAIRE FreeStyle Comfort Accessories/i, "caire-freestyle-comfort"],
  [/Inogen Rove 6 Accessories/i, "inogen-rove-6"],
  [/Inogen Rove 4 Accessories/i, "inogen-rove-4"],
  [/SimplyGo Mini Accessories/i, "philips-simplygo-mini"],
  [/OxyHome 5L Concentrator Accessories/i, "oxyhome-5l"],
];

const ALL_SLUGS = CONFIGS.map((c) => c.slug);

/* -------------------------------- import --------------------------------- */

function buildProducts(rows: Record<string, string>[]): ProductRow[] {
  const products: ProductRow[] = [];
  for (const cfg of CONFIGS) {
    const row = rows.find((r) => r["ID"] === cfg.id);
    if (!row) {
      console.warn(`seed: missing product row ${cfg.id} (${cfg.slug})`);
      continue;
    }
    const sku = row["SKU"] ?? "";
    const variations = rows.filter((v) => v["Parent"] === sku && v["Type"] === "variation");
    const opts: ProductRow["batteryOptions"] = variations.map((v) => {
      const label = (v["Name"] ?? "").split(" - ").slice(1).join(" - ").trim() || (v["Name"] ?? "").trim();
      const price = moneyVal(v["Sale price"] ?? "") ?? moneyVal(v["Regular price"] ?? "") ?? 0;
      return { id: slugify(label), label, price };
    });
    if (opts.length === 0) {
      const base = moneyVal(row["Sale price"] ?? "") ?? moneyVal(row["Regular price"] ?? "") ?? 0;
      const fallbackLabel = cfg.type === "Home" ? "Standard" : "Standard Battery";
      opts.push({ id: slugify(fallbackLabel), label: fallbackLabel, price: base });
    }

    const images = (row["Images"] ?? "")
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);

    const meta: Record<string, string> = {};
    for (const [key, value] of Object.entries(row)) {
      if (!key.startsWith("Meta: ")) continue;
      const trimmed = (value ?? "").trim();
      if (trimmed) meta[key.slice("Meta: ".length)] = trimmed;
    }
    const metaGet = (key: string, fallback: string): string => meta[key] ?? fallback;

    const fallback = FALLBACK[cfg.slug] ?? { weight: 0, dims: "" };
    const weight = moneyVal(row["Weight (lbs)"] ?? "") ?? fallback.weight;
    const parts = [row["Length (in)"], row["Width (in)"], row["Height (in)"]].map((d) =>
      (d ?? "").trim(),
    );
    const dims = parts.every(Boolean)
      ? `${parts[0]} \u00d7 ${parts[1]} \u00d7 ${parts[2]} in`
      : fallback.dims;

    const flow = metaGet("pulse_flow_settings", "");
    const nums = (flow.match(/\d+/g) ?? []).map(Number);
    const maxSetting = nums.length > 0 ? Math.max(...nums) : cfg.type === "Home" ? 5 : 4;
    let settings =
      cfg.type === "Home" ? `1 \u2013 ${maxSetting} LPM` : `1 \u2013 ${maxSetting}`;
    if (nums.length === 0) settings = cfg.type === "Home" ? "0 \u2013 5 LPM" : "1 \u2013 4";

    const batteryText = metaGet("battery_duration", "");
    const battery = batteryText || "Plug-in power";
    let batteryHours = parseHours(batteryText);
    if (batteryHours === 0 && cfg.slug === "oxyhome-5l") batteryHours = 24.0;

    const noiseRaw = metaGet("noise_level", "");
    const noiseMatch = noiseRaw.match(/(\d+(?:\.\d+)?)/);
    const noise = noiseMatch ? `${noiseMatch[1]} dB` : cfg.type === "Home" ? "45 dB" : "39 dB";

    const name = row["Name"] ?? "";
    const short = clean(row["Short description"] ?? "") || name;
    let delivery = metaGet("oxygen_delivery_type", "Pulse Dose");
    if (cfg.slug === "oxyhome-5l") delivery = "Continuous Flow";
    const style =
      cfg.type === "Home" ? "stationary home oxygen concentrator" : "portable oxygen concentrator";
    const settingsNoLpm = settings.replace(" LPM", "");
    const tagline = `Shop the ${name} with ${settingsNoLpm} settings, a ${weight} lb design and battery power for life on the go.`;

    const included = [name];
    if (cfg.type === "Home") {
      included.push("Oxygen tubing", "Nasal cannula", "Humidifier bottle", "User manual");
    } else {
      included.push(
        "Battery pack (choose your option at checkout)",
        "AC power supply",
        "DC power cable",
        "Carry bag",
        "Nasal cannula",
        "User manual",
      );
    }

    const batteryBullet =
      cfg.type === "Home"
        ? "People who want continuous home oxygen"
        : "People who want dependable battery power for daily mobility";
    const travelBullet =
      meta["faa_approved"] === "Yes"
        ? "Travelers who need an FAA-accepted oxygen concentrator"
        : "Home oxygen users who prefer continuous flow";
    const bestFor = [
      `Users looking for a ${weight} lb ${style}`,
      `Customers who need ${settingsNoLpm} flow settings`,
      batteryBullet,
      travelBullet,
      "Caregivers comparing oxygen equipment for a loved one",
    ];

    products.push({
      slug: cfg.slug,
      name,
      brand: cfg.brand,
      type: cfg.type,
      price: Math.min(...opts.map((o) => o.price)),
      image: images[0] ?? "",
      gallery: images,
      tagline,
      short,
      weight,
      settings,
      maxSetting,
      battery,
      batteryHours,
      warranty: metaGet("warranty", "1 Year"),
      noise,
      faa: meta["faa_approved"] === "Yes",
      sku,
      batteryOptions: opts,
      delivery,
      dimensions: dims,
      bestFor,
      included,
    });
  }
  return products;
}

function buildAccessories(rows: Record<string, string>[]): AccessoryRow[] {
  const accessories: AccessoryRow[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (row["Type"] !== "simple") continue;
    const cats = row["Categories"] ?? "";
    if (cats.includes("Portable Oxygen Concentrators") || cats.includes("Home Oxygen Concentrators")) {
      continue;
    }
    const name = row["Name"] ?? "";
    let id = slugify(name);
    if (seen.has(id)) id = `${id}-${row["SKU"] ?? ""}`;
    seen.add(id);
    const price = moneyVal(row["Sale price"] ?? "") ?? moneyVal(row["Regular price"] ?? "") ?? 0;
    const images = (row["Images"] ?? "")
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);
    let fits = Array.from(
      new Set(SLUG_MATCHERS.filter(([re]) => re.test(cats)).map(([, slug]) => slug)),
    ).sort();
    if (fits.length === 0) fits = ALL_SLUGS;
    const last = (cats.split(">").pop() ?? "").trim();
    let note = "Compatible with most O2 Go concentrators.";
    if (last && last.includes("Accessories") && last !== "Oxygen Concentrator Accessories") {
      note = `Fits the ${last.replace(/ Accessories/g, "").replace(/ Concentrator/g, "")}.`;
    }
    accessories.push({
      id,
      name,
      price,
      image: images[0] ?? "/images/accessories-flatlay.jpg",
      note,
      fits,
    });
  }
  return accessories;
}

async function main() {
  const rows = parseCsv(readFileSync(csvPath(), "utf8"));
  const products = buildProducts(rows);
  const accessories = buildAccessories(rows);

  for (const product of products) await saveProduct(product);
  for (const accessory of accessories) await saveAccessory(accessory);
  await ensureDefaultAdmin();

  console.log(`DB ${DB_NAME}`);
  console.log(`seeded products=${products.length} accessories=${accessories.length} rows=${rows.length}`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
