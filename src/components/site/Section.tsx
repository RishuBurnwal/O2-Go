import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SectionHeading({ title, sub, align = "center", action }: { title: ReactNode; sub?: string; align?: "center" | "left"; action?: ReactNode }) {
  return (
    <div className={cn("mb-10 flex animate-fade-up gap-4", align === "center" ? "flex-col items-center text-center" : "flex-col sm:flex-row sm:items-end sm:justify-between")}>
      <div className={align === "center" ? "max-w-2xl" : ""}>
        <h2 className="text-3xl font-extrabold text-navy md:text-[2.15rem]">{title}</h2>
        <span className={cn("mt-3 block h-1 w-12 rounded-full bg-success", align === "center" && "mx-auto")} />
        {sub && <p className="mt-4 text-muted-foreground">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function IconBubble({ children, tone = "mint" }: { children: ReactNode; tone?: "mint" | "sky" }) {
  return (
    <span className={cn("grid size-16 shrink-0 place-items-center rounded-full", tone === "mint" ? "bg-mint text-success" : "bg-sky text-primary")}>
      {children}
    </span>
  );
}
