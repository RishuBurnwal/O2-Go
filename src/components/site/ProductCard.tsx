import { Link } from "@tanstack/react-router";
import { ArrowRight, BatteryFull, Feather, Gauge } from "lucide-react";
import { brandName, money, type Product } from "@/lib/catalog";

export function ProductCard({ p }: { p: Product }) {
  // `model` is derived from the manufacturer name and can carry a leading ® / ™.
  const modelName = p.model.replace(/^[®™\s]+/, "").trim() || p.name;
  return (
    <Link
      to="/products/$slug"
      params={{ slug: p.slug }}
      className="group card-soft lift flex h-full flex-col overflow-hidden"
    >
      <div className="relative aspect-square overflow-hidden bg-white">
        <img
          src={p.image}
          alt={p.fullName}
          loading="lazy"
          width={600}
          height={600}
          className="size-full object-contain p-3 transition-transform duration-500 group-hover:scale-[1.04]"
        />
        {p.badge && (
          <span className="absolute left-3 top-3 rounded-full bg-highlight px-2.5 py-1 text-xs font-bold text-primary-foreground">
            {p.badge}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-bold uppercase tracking-wider text-primary">
          {brandName(p.brand)}
        </p>
        <h3 className="mt-1 text-lg font-bold leading-snug text-navy">{modelName}</h3>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Feather className="size-4 shrink-0 text-success" />
            {p.weight} lb
          </span>
          <span className="inline-flex items-center gap-1.5">
            <BatteryFull className="size-4 shrink-0 text-success" />
            {p.battery}
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Gauge className="size-4 shrink-0 text-success" />
            {p.settings} settings
          </span>
        </div>
        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <span className="flex items-baseline gap-2">
            <span className="text-xl font-extrabold tabular-nums text-navy">{money(p.price)}</span>
            {p.compareAtPrice != null && (
              <span className="text-sm font-semibold tabular-nums text-muted-foreground line-through">
                {money(p.compareAtPrice)}
              </span>
            )}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/30 px-3 py-1.5 text-sm font-semibold text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
            View <ArrowRight className="size-4" />
          </span>
        </div>
      </div>
    </Link>
  );
}
