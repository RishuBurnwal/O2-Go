import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="O2 Go home">
      <svg viewBox="0 0 48 48" className="size-10 shrink-0" aria-hidden>
        <rect width="48" height="48" rx="13" className={inverted ? "fill-navy-foreground/10" : "fill-navy"} />
        <circle
          cx="17.6"
          cy="24"
          r="8.2"
          fill="none"
          className="stroke-navy-foreground"
          strokeWidth="4.2"
        />
        <path
          d="M28.6 18.6 35.1 24l-6.5 5.4M36.5 18.6 43 24l-6.5 5.4"
          fill="none"
          className="stroke-success"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="leading-none">
        <span
          className={cn(
            "block font-display text-[1.35rem] font-extrabold tracking-tight",
            inverted ? "text-navy-foreground" : "text-navy",
          )}
        >
          O<span className="align-super text-[0.82em]">2</span>
        </span>
        <span
          className={cn(
            "block text-[0.68rem] font-semibold tracking-[0.2em]",
            inverted ? "text-navy-foreground/70" : "text-success",
          )}
        >
          GO
        </span>
      </span>
    </Link>
  );
}
