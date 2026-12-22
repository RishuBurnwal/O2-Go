import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { ArrowRight, Check, RotateCcw, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { brandName, brands, money, products, useCatalogVersion, type Product } from "@/lib/catalog";
import { ProductCard } from "@/components/site/ProductCard";
import { Crumbs } from "@/components/site/Blocks";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/shop")({
  validateSearch: z.object({
    // The router JSON-parses numeric search values, so coerce every value back to a string.
    brand: z.coerce.string().optional(),
    type: z.coerce.string().optional(),
    battery: z.coerce.string().optional(),
    weight: z.coerce.string().optional(),
    settings: z.coerce.string().optional(),
    feature: z.coerce.string().optional(),
    sort: z.coerce.string().optional(),
  }),
  head: () => ({ meta: [{ title: "Shop Oxygen Concentrators | O2 Go" }, { name: "description", content: "Browse portable oxygen concentrators by brand, weight, battery life and flow settings." }, { property: "og:title", content: "Shop Oxygen Concentrators" }, { property: "og:description", content: "Browse portable oxygen concentrators by brand, weight and battery life." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Shop,
});

type GroupId = "brand" | "type" | "battery" | "weight" | "settings" | "feature";
type Option = { id: string; label: string; test: (p: Product) => boolean };
type Group = { id: GroupId; label: string; options: Option[] };

const brandOptions = (): Option[] =>
  brands
    .filter((b) => products.some((p) => p.brand === b.slug))
    .map((b) => ({ id: b.slug, label: b.name, test: (p) => p.brand === b.slug }));

const typeOptions = (): Option[] =>
  [...new Set(products.map((p) => p.type))].map((t) => ({
    id: t,
    label: t,
    test: (p) => p.type === t,
  }));

const batteryOptions: Option[] = [
  { id: "4h", label: "4+ hours", test: (p) => p.batteryHours >= 4 },
  { id: "6h", label: "6+ hours", test: (p) => p.batteryHours >= 6 },
  { id: "8h", label: "8+ hours", test: (p) => p.batteryHours >= 8 },
];

const weightOptions: Option[] = [
  { id: "under-3lb", label: "Under 3 lb", test: (p) => p.weight < 3 },
  { id: "under-5lb", label: "Under 5 lb", test: (p) => p.weight < 5 },
];

const settingOptions: Option[] = [
  { id: "4-settings", label: "4+ settings", test: (p) => p.maxSetting >= 4 },
  { id: "5-settings", label: "5+ settings", test: (p) => p.maxSetting >= 5 },
  { id: "6-settings", label: "6+ settings", test: (p) => p.maxSetting >= 6 },
];

const featureOptions: Option[] = [
  { id: "faa", label: "FAA approved", test: (p) => p.faa },
  { id: "light", label: "Under 3.5 lb", test: (p) => p.weight <= 3.5 },
  { id: "battery", label: "6+ hours battery", test: (p) => p.batteryHours >= 6 },
  { id: "six", label: "6 flow settings", test: (p) => p.maxSetting >= 6 },
];

const buildGroups = (): Group[] => [
  { id: "brand", label: "Brand", options: brandOptions() },
  { id: "type", label: "Type", options: typeOptions() },
  { id: "battery", label: "Battery life", options: batteryOptions },
  { id: "weight", label: "Weight", options: weightOptions },
  { id: "settings", label: "Flow settings", options: settingOptions },
  { id: "feature", label: "Features", options: featureOptions },
];

const list = (value?: string) => (value ? value.split(",").filter(Boolean) : []);

/** One group passes when nothing is picked, or when at least one pick matches (OR within a group). */
const groupMatches = (p: Product, group: Group, picked: string[]) =>
  picked.length === 0 || group.options.some((o) => picked.includes(o.id) && o.test(p));

function Shop() {
  useCatalogVersion();
  const groups = buildGroups();
  const s = Route.useSearch();
  const nav = Route.useNavigate();

  const picks: Record<GroupId, string[]> = {
    brand: list(s.brand),
    type: list(s.type),
    battery: list(s.battery),
    weight: list(s.weight),
    settings: list(s.settings),
    feature: list(s.feature),
  };

  const updateGroup = (key: GroupId, values: string[]) => {
    nav({ to: "/shop", search: (prev) => ({ ...prev, [key]: values.length ? values.join(",") : undefined }) });
  };

  const toggle = (key: GroupId, value: string) =>
    updateGroup(key, picks[key].includes(value) ? picks[key].filter((v) => v !== value) : [...picks[key], value]);

  const clearFilters = () =>
    nav({
      to: "/shop",
      search: (prev) => ({
        ...prev,
        brand: undefined,
        type: undefined,
        battery: undefined,
        weight: undefined,
        settings: undefined,
        feature: undefined,
      }),
    });

  // AND across groups, OR inside each group.
  let results = products.filter((p) => groups.every((g) => groupMatches(p, g, picks[g.id])));

  if (s.sort === "price") results = [...results].sort((a, b) => a.price - b.price);
  else if (s.sort === "price-desc") results = [...results].sort((a, b) => b.price - a.price);
  else if (s.sort === "weight") results = [...results].sort((a, b) => a.weight - b.weight);
  else if (s.sort === "battery") results = [...results].sort((a, b) => b.batteryHours - a.batteryHours);

  // Facet count: keep every other active group, then add this option to its own group (OR).
  const countFor = (group: Group, optionId: string) => {
    const picked = picks[group.id];
    const trial = picked.includes(optionId) ? picked : [...picked, optionId];
    return products.filter(
      (p) =>
        groups.every((g) => g.id === group.id || groupMatches(p, g, picks[g.id])) &&
        groupMatches(p, group, trial),
    ).length;
  };

  const activeCount = groups.reduce((sum, g) => sum + picks[g.id].length, 0);
  const activeChips = groups.flatMap((g) =>
    picks[g.id].map((id) => ({
      key: `${g.id}-${id}`,
      label: g.options.find((o) => o.id === id)?.label ?? id,
      remove: () => toggle(g.id, id),
    })),
  );

  const filterSignature = groups.map((g) => `${g.id}:${picks[g.id].join("|")}`).join(",");
  const bestMatch = results.length === 1 ? results[0] : undefined;

  const FilterCheckbox = ({ id, on, label, count, onChange }: { id: string; on: boolean; label: string; count: number; onChange: () => void }) => (
    <label
      htmlFor={id}
      className={cn(
        "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
        on ? "bg-sky font-semibold text-primary" : "text-navy hover:bg-canvas",
        !on && count === 0 && "text-muted-foreground",
      )}
    >
      <span className="relative grid size-[18px] shrink-0 place-items-center">
        <input
          id={id}
          type="checkbox"
          checked={on}
          onChange={onChange}
          className="peer size-[18px] cursor-pointer appearance-none rounded-[5px] border-2 border-border bg-background transition-colors checked:border-primary checked:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        />
        <Check
          aria-hidden
          strokeWidth={3.5}
          className="pointer-events-none absolute size-3 text-primary-foreground opacity-0 transition-opacity peer-checked:opacity-100"
        />
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className={cn("shrink-0 text-xs tabular-nums", on ? "text-primary" : "text-muted-foreground")}>{count}</span>
    </label>
  );

  return (
    <div className="container-x py-10">
      <Crumbs items={[{ label: "Shop" }]} />
      <h1 className="mt-4 text-4xl font-extrabold text-navy animate-fade-up">Oxygen Concentrators</h1>
      <p className="mt-2 text-muted-foreground" aria-live="polite">Showing <span className="font-semibold text-navy">{results.length}</span> of {products.length} devices · Free shipping on every order</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="card-soft h-fit space-y-5 p-5 lg:sticky lg:top-32">
          <div className="flex items-center justify-between gap-2">
            <p className="inline-flex items-center gap-2 font-bold text-navy"><SlidersHorizontal className="size-4 text-primary" />Filters {activeCount > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{activeCount}</span>}</p>
            {activeCount > 0 && <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 text-xs font-semibold text-primary"><X className="size-3.5" />Clear all</button>}
          </div>

          {groups.map((g) => (
            <div key={g.id}>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{g.label}</p>
              <div className="space-y-0.5">
                {g.options.map((o) => (
                  <FilterCheckbox
                    key={o.id}
                    id={`filter-${g.id}-${o.id}`}
                    on={picks[g.id].includes(o.id)}
                    label={o.label}
                    count={countFor(g, o.id)}
                    onChange={() => toggle(g.id, o.id)}
                  />
                ))}
              </div>
            </div>
          ))}

          <div className="rounded-xl bg-canvas p-3 text-xs text-muted-foreground">
            <span className="font-semibold text-navy">Picks in one group add together.</span> Groups narrow each other.
          </div>
        </aside>

        <div>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {activeChips.map((c) => (
                <button key={c.key} type="button" onClick={c.remove} className="inline-flex items-center gap-1.5 rounded-full bg-sky px-3 py-1 text-sm font-semibold text-primary">
                  {c.label} <X className="size-3.5" />
                </button>
              ))}
              {activeChips.length > 0 && (
                <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 px-1 text-sm font-semibold text-muted-foreground hover:text-navy">
                  <X className="size-3.5" />Clear all
                </button>
              )}
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-navy">Sort by
              <select value={s.sort ?? ""} onChange={(e) => nav({ to: "/shop", search: (p) => ({ ...p, sort: e.target.value || undefined }) })} className="h-10 rounded-lg border border-border bg-background px-3">
                <option value="">Featured</option>
                <option value="price">Price: low to high</option>
                <option value="price-desc">Price: high to low</option>
                <option value="weight">Lightest first</option>
                <option value="battery">Longest battery</option>
              </select>
            </label>
          </div>

          {activeCount > 0 && results.length > 0 && (
            <div className={cn("mb-5 rounded-2xl border p-4 sm:p-5", bestMatch ? "border-success/50 bg-mint" : "border-border bg-canvas")}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                {bestMatch ? (
                  <div className="flex min-w-0 items-center gap-3">
                    <img src={bestMatch.image} alt="" width={72} height={72} className="size-16 shrink-0 rounded-xl bg-white object-contain p-1" />
                    <div className="min-w-0">
                      <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-success"><Sparkles className="size-3.5" />Best match for you</p>
                      <p className="truncate font-bold text-navy">{bestMatch.name}</p>
                      <p className="truncate text-sm text-muted-foreground">{brandName(bestMatch.brand)} · {money(bestMatch.price)} · {bestMatch.weight} lb · {bestMatch.battery}</p>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="font-bold text-navy">{results.length} devices fit all your filters</p>
                    <p className="text-sm text-muted-foreground">Refine one more group to find your best match.</p>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  {bestMatch && (
                    <Link to="/products/$slug" params={{ slug: bestMatch.slug }} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">
                      View it <ArrowRight className="size-4" />
                    </Link>
                  )}
                  <Link to="/survey" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
                    Not sure? Take the 10-question quiz <ArrowRight className="size-4" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {results.length === 0 ? (
            <div className="card-soft p-10 text-center sm:p-12">
              <p className="text-lg font-bold text-navy">No devices match these filters</p>
              <p className="mt-1 text-muted-foreground">Remove one filter or let the quiz suggest a match.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <button type="button" onClick={clearFilters} className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-foreground">
                  <RotateCcw className="size-4" />Clear all filters
                </button>
                <Link to="/survey" className="inline-flex h-11 items-center gap-2 rounded-xl border border-border px-5 font-semibold text-navy hover:bg-canvas">
                  Take the quiz <ArrowRight className="size-4" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {results.map((p, i) => (
                <div key={`${p.slug}-${filterSignature}`} className="animate-pop" style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}>
                  <ProductCard p={p} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
