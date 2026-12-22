import { BadgeCheck, Star } from "lucide-react";
import { reviews, useCatalogVersion, type Review } from "@/lib/catalog";

function Stars() {
  return (
    <span className="flex gap-0.5 text-success" aria-label="5 out of 5 stars">
      {Array.from({ length: 5 }).map((_, i) => <Star key={i} className="size-4 fill-current" strokeWidth={0} />)}
    </span>
  );
}

function Card({ r, hidden }: { r: Review; hidden?: boolean }) {
  return (
    <figure aria-hidden={hidden || undefined} className="card-soft w-[300px] shrink-0 p-5 sm:w-[340px]">
      <div className="flex items-center justify-between">
        <Stars />
        <span className="text-xs font-semibold text-muted-foreground">{r.date}</span>
      </div>
      <figcaption className="mt-3 text-sm font-bold text-navy">{r.title}</figcaption>
      <blockquote className="mt-1 line-clamp-3 text-sm text-muted-foreground">{r.body}</blockquote>
      <p className="mt-3 text-sm font-semibold text-navy">{r.name} <span className="font-normal text-muted-foreground">· {r.city}</span></p>
      {r.verified && (
        <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-success">
          <BadgeCheck className="size-3.5" /> Verified · Trustpilot
        </p>
      )}
    </figure>
  );
}

/** One row: two identical groups make an exact -50% loop with no seam.
 *  It travels right → left; the duplicate group is hidden from assistive tech. */
function Row({ items }: { items: Review[] }) {
  return (
    <div className="marquee-mask overflow-hidden">
      <div className="marquee flex w-max gap-5 pr-5">
        {items.map((r) => <Card key={r.name} r={r} />)}
        {items.map((r) => <Card key={`${r.name}-duplicate`} r={r} hidden />)}
      </div>
    </div>
  );
}

export function Reviews() {
  useCatalogVersion();
  return (
    <section className="overflow-hidden bg-canvas py-16">
      <div className="container-x">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-background px-3 py-1 text-sm font-semibold text-success">
            <Star className="size-4 fill-current" strokeWidth={0} /> 4.9 / 5 from 2,400+ reviews
          </span>
          <h2 className="mt-3 animate-fade-up text-3xl font-extrabold text-navy md:text-[2.15rem]">What Our Customers Say</h2>
          <span className="mt-3 block h-1 w-12 rounded-full bg-success" />
          <p className="mt-3 text-muted-foreground">Real feedback from oxygen users across the United States.</p>
        </div>
      </div>
      <Row items={reviews} />
    </section>
  );
}
