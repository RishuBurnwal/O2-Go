import { useRef } from "react";
import type { JSX, MouseEvent } from "react";
import { Calendar } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A reusable US-format date field.
 *
 * The whole control is a clickable <button> that shows the date as
 * "MM-DD-YYYY" (placeholder "MM-DD-YYYY" when empty). A real
 * <input type="date"> sits invisibly over the field and owns the native
 * picker; the button simply forwards its click to that input via
 * `showPicker()`. `value` is always an ISO "YYYY-MM-DD" string (or "").
 */
export type DateFieldProps = {
  id: string;
  /** ISO "YYYY-MM-DD" or "" when empty. */
  value: string;
  /** Receives the ISO "YYYY-MM-DD" value (or "" when cleared). */
  onChange: (iso: string) => void;
  /** ISO min date for the native picker. */
  min?: string;
  /** Extra classes for the outer wrapper (height/padding handled internally). */
  className?: string;
  /** Red border when true. */
  invalid?: boolean;
  /** Accessible label for the native input; falls back to `id`. */
  label?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

/** Convert an ISO "YYYY-MM-DD" string to US "MM-DD-YYYY"; "" for empty/invalid. */
export function toUSDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return "";
  const [, year = "", month = "", day = ""] = match;
  return `${month}-${day}-${year}`;
}

export function DateField(props: DateFieldProps): JSX.Element {
  const {
    id,
    value,
    onChange,
    min,
    className,
    invalid = false,
    label,
    "aria-describedby": ariaDescribedBy,
    "aria-invalid": ariaInvalid,
  } = props;

  const inputRef = useRef<HTMLInputElement>(null);
  const display = toUSDate(value);
  const accessibleLabel = label ?? id;
  const isInvalid = ariaInvalid ?? invalid;

  const openPicker = () => {
    const input = inputRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    if (!input) return;
    try {
      if (typeof input.showPicker === "function") input.showPicker();
      else {
        input.focus();
        input.click();
      }
    } catch {
      input.focus();
      input.click();
    }
  };

  const handleFieldClick = (_event: MouseEvent<HTMLElement>) => {
    openPicker();
  };

  return (
    <div className={cn("relative", className)}>
      <button
        type="button"
        id={id}
        onClick={handleFieldClick}
        aria-invalid={isInvalid || undefined}
        aria-describedby={ariaDescribedBy}
        className={cn(
          "flex h-12 w-full cursor-pointer items-center gap-2 rounded-xl border bg-background px-3.5 text-left text-navy outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20",
          invalid ? "border-highlight" : "border-border",
        )}
      >
        <Calendar className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className={cn(display ? "text-navy" : "text-muted-foreground/70")}>
          {display || "MM-DD-YYYY"}
        </span>
      </button>

      <input
        ref={inputRef}
        type="date"
        value={value}
        min={min}
        onChange={(event) => onChange(event.target.value)}
        onClick={handleFieldClick}
        aria-label={accessibleLabel}
        aria-invalid={isInvalid || undefined}
        aria-describedby={ariaDescribedBy}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </div>
  );
}
