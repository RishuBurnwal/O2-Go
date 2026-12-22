import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Check, X } from "lucide-react";
import { brandName, money, products, useCatalogVersion } from "@/lib/catalog";
import { Crumbs, CallBanner } from "@/components/site/Blocks";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/compare")({
  head: () => ({ meta: [{ title: "Compare Portable Oxygen Concentrators | O2 Go" }, { name: "description", content: "Side-by-side comparison of weight, battery life, settings, noise and warranty." }, { property: "og:title", content: "Compare Portable Oxygen Concentrators" }, { property: "og:description", content: "Side-by-side comparison of weight, battery life, settings, noise and warranty." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Compare,
});

const rows: { label: string; get: (p: (typeof products)[number]) => string; best?: "min" | "max"; num?: (p: (typeof products)[number]) => number }[] = [
  { label: "Price", get: (p) => money(p.price), best: "min", num: (p) => p.price },
  { label: "Weight", get: (p) => p.weight + " lb", best: "min", num: (p) => p.weight },
  { label: "Battery runtime", get: (p) => p.battery, best: "max", num: (p) => p.batteryHours },
  { label: "Pulse settings", get: (p) => p.settings },
  { label: "Noise level", get: (p) => p.noise },
  { label: "Warranty", get: (p) => p.warranty },
];

function Compare() {
  useCatalogVersion();
  const [sel, setSel] = useState(products.slice(0, 3).map((p) => p.slug));
  const [removing, setRemoving] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const chosen = products.filter((p) => sel.includes(p.slug));
  const toggle = (slug: string) => {
    if (sel.includes(slug)) {
      setRemoving((r) => [...r, slug]);
      // 300ms > the 250ms pop-out so the column animation finishes before unmounting.
      window.setTimeout(() => {
        setSel((c) => c.filter((x) => x !== slug));
        setRemoving((r) => r.filter((x) => x !== slug));
      }, 300);
      return;
    }
    if (sel.length >= 4) {
      setNotice("You can compare up to 4 devices. Remove one first.");
      window.setTimeout(() => setNotice(""), 2500);
      return;
    }
    setSel((c) => [...c, slug]);
  };
  return (
    <>
      <div className="container-x py-10">
        <Crumbs items={[{ label: "Compare" }]} />
        <h1 className="mt-4 text-4xl font-extrabold text-navy animate-fade-up">Compare Concentrators</h1>
        <p className="mt-2 text-muted-foreground">Pick up to 4 models. The best value in each row is highlighted in green.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          {products.map((p) => (
            <button
              key={p.slug}
              onClick={() => toggle(p.slug)}
              aria-pressed={sel.includes(p.slug)}
              className={cn(
                "inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-all duration-200",
                sel.includes(p.slug) ? "border-primary bg-sky text-primary" : "border-border text-navy hover:border-primary hover:-translate-y-0.5",
                removing.includes(p.slug) && "scale-90 opacity-50",
              )}
            >
              {sel.includes(p.slug) && <Check className="size-4" />}{p.name}
            </button>
          ))}
        </div>
        {notice && <p className="mt-3 rounded-lg bg-canvas p-3 text-sm font-semibold text-highlight animate-fade-up">{notice}</p>}

        {chosen.length === 0 ? (
          <div className="card-soft mt-8 p-12 text-center">
            <p className="text-lg font-bold text-navy">Pick a product to start comparing</p>
            <p className="mt-1 text-muted-foreground">Use the buttons above to add devices.</p>
          </div>
        ) : (
          <div className="card-soft mt-8 overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead><tr><th className="w-44" />{chosen.map((p) => (
                <th key={p.slug} className={cn("origin-top p-5 text-left align-top will-change-transform", removing.includes(p.slug) ? "animate-pop-out" : "animate-pop")}>
                  <img src={p.image} alt={p.name} className="aspect-square w-full max-w-40 rounded-xl bg-white object-contain p-2" />
                  <p className="mt-3 text-lg font-bold leading-snug text-navy">{p.name}</p>
                  <p className="text-xs font-bold uppercase tracking-wider text-primary">By {brandName(p.brand)}</p>
                  <Link to="/products/$slug" params={{ slug: p.slug }} className="mt-2 inline-flex text-sm font-semibold text-primary">View details</Link>
                </th>))}</tr></thead>
              <tbody>
                {rows.map((r) => {
                  const vals = chosen.map((p) => r.num?.(p) ?? 0);
                  const target = r.best === "min" ? Math.min(...vals) : Math.max(...vals);
                  return (
                    <tr key={r.label} className="border-t border-border">
                      <th className="bg-canvas p-5 text-left text-sm font-semibold text-muted-foreground">{r.label}</th>
                      {chosen.map((p) => <td key={p.slug} className={cn("p-5 font-semibold text-navy", r.best && r.num?.(p) === target && "text-success")}>{r.get(p)}</td>)}
                    </tr>
                  );
                })}
                <tr className="border-t border-border"><th className="bg-canvas p-5 text-left text-sm font-semibold text-muted-foreground">FAA compliant</th>{chosen.map((p) => <td key={p.slug} className="p-5">{p.faa ? <Check className="size-5 text-success" /> : <X className="size-5 text-muted-foreground" />}</td>)}</tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
      <CallBanner />
    </>
  );
}
