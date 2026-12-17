// Regenerate the static site catalog from the MariaDB database.
//
// Usage: node scripts/export-catalog.ts
//
// The admin panel edits the hosted MariaDB catalog; this script turns the
// current database rows back into `src/lib/generated-products.ts` and
// `src/lib/generated-accessories.ts` so the storefront build stays in sync.
import { writeFileSync, existsSync } from "node:fs";
import path from "node:path";

import { listAccessories, listProducts } from "../src/lib/db.server.ts";

const root = process.cwd();
const outDir = path.join(root, "src", "lib");

function stringify(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

async function main() {
  const products = (await listProducts()).map((p) => ({
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    type: p.type,
    price: p.price,
    image: p.image,
    gallery: p.gallery,
    tagline: p.tagline,
    short: p.short,
    weight: p.weight,
    settings: p.settings,
    maxSetting: p.maxSetting,
    battery: p.battery,
    batteryHours: p.batteryHours,
    warranty: p.warranty,
    noise: p.noise,
    faa: p.faa,
    sku: p.sku,
    batteryOptions: p.batteryOptions,
    delivery: p.delivery,
    dimensions: p.dimensions,
    bestFor: p.bestFor,
    included: p.included,
  }));

  const accessories = (await listAccessories()).map((a) => ({
    id: a.id,
    name: a.name,
    price: a.price,
    image: a.image,
    note: a.note,
    fits: a.fits,
  }));

  const header =
    "// AUTO-GENERATED from OCS-Products-All.csv by .freebuff/gen_catalog.py. Do not edit by hand.";

  const productsTs =
    `${header}\n` +
    "export type GenBatteryOption = { id: string; label: string; price: number };\n" +
    "export type GenProduct = {\n" +
    "  slug: string; name: string; brand: string; type: \"Portable\" | \"Home\"; price: number;\n" +
    "  image: string; gallery: string[]; tagline: string; short: string; weight: number;\n" +
    "  settings: string; maxSetting: number; battery: string; batteryHours: number;\n" +
    "  warranty: string; noise: string; faa: boolean; sku: string; batteryOptions: GenBatteryOption[];\n" +
    "  delivery: string; dimensions: string; bestFor: string[]; included: string[];\n" +
    "};\n\n" +
    "export const generatedProducts: GenProduct[] = " +
    stringify(products) +
    ";\n";

  const accessoriesTs =
    `${header}\n` +
    "export type GenAccessory = { id: string; name: string; price: number; image: string; note: string; fits: string[] };\n\n" +
    "export const generatedAccessories: GenAccessory[] = " +
    stringify(accessories) +
    ";\n";

  writeFileSync(path.join(outDir, "generated-products.ts"), productsTs, "utf8");
  writeFileSync(path.join(outDir, "generated-accessories.ts"), accessoriesTs, "utf8");

  for (const stale of ["generated-products.json", "generated-accessories.json"]) {
    const candidate = path.join(outDir, stale);
    if (existsSync(candidate)) {
      // Keep old JSON artifacts out of the tree; TS modules are the only output.
      console.warn(`export-catalog: stale artifact left in place (${candidate})`);
    }
  }

  console.log(
    `exported products=${products.length} accessories=${accessories.length} -> src/lib/generated-*.ts`,
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
