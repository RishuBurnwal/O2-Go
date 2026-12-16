// Product seed data is generated from OCS-Products-All.csv by .freebuff/gen_catalog.py.
// Regenerate with: python .freebuff/gen_catalog.py
import { generatedProducts, type GenBatteryOption, type GenProduct } from "./generated-products";

export type BatteryOption = GenBatteryOption;

export type ProductSeed = GenProduct;

export const productSeeds: ProductSeed[] = generatedProducts;
