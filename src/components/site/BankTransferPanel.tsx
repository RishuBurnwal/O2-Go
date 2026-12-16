import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, CircleCheck, Copy, Landmark, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { store } from "@/lib/catalog";
import { cn } from "@/lib/utils";

type Props = {
  /** Human-friendly order reference shown to the shopper and used as the memo. */
  orderRef: string;
  /** Pre-formatted total, e.g. "$2,149". */
  totalLabel: string;
  /** Called once when the transfer details are submitted (e.g. to clear the cart). */
  onSubmitted: () => void;
  /** Validate the surrounding checkout form; return false to block submission. */
  validate?: () => boolean;
};

const REDIRECT_SECONDS = 10;

export function BankTransferPanel({ orderRef, totalLabel, onSubmitted, validate }: Props) {
  const navigate = useNavigate();
  const [submitted, setSubmitted] = useState(false);
  const [seconds, setSeconds] = useState(REDIRECT_SECONDS);
  const [payerName, setPayerName] = useState("");
  const [transactionRef, setTransactionRef] = useState("");
  const [note, setNote] = useState("");
  const [fileName, setFileName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  // After the shopper submits proof of payment, wait, then return home.
  useEffect(() => {
    if (!submitted) return;
    const timer = window.setInterval(() => setSeconds((s) => s - 1), 1000);
    return () => window.clearInterval(timer);
  }, [submitted]);

  useEffect(() => {
    if (submitted && seconds <= 0) navigate({ to: "/" });
  }, [seconds, submitted, navigate]);

  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value.replace(/\s+/g, ""));
      toast.success(`${label} copied`);
    } catch {
      toast.error("Could not copy — please copy it manually.");
    }
  };

  const rows: { label: string; value: string; copyValue?: string }[] = [
    { label: "Account holder", value: store.bank.accountName },
    { label: "Bank name", value: store.bank.bankName },
    {
      label: "Account number",
      value: store.bank.accountNumber,
      copyValue: store.bank.accountNumber,
    },
    {
      label: "Routing number",
      value: store.bank.routingNumber,
      copyValue: store.bank.routingNumber,
    },
    { label: "Account type", value: store.bank.accountType },
    {
      label: "Amount to transfer",
      value: totalLabel,
      copyValue: totalLabel.replace(/[^0-9.]/g, ""),
    },
  ];

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (validate && !validate()) return;
    const next: Record<string, string> = {};
    if (payerName.trim().length < 2) next["payerName"] = "Enter the name used for the transfer.";
    if (transactionRef.trim().length < 3)
      next["transactionRef"] = "Enter the transfer/transaction reference.";
    if (!fileName) next["file"] = "Upload a screenshot of your transfer.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSubmitted(true);
    onSubmitted();
    toast.success("Transfer details received");
  };

  if (submitted) {
    return (
      <div
        className="mt-4 rounded-xl border border-success/40 bg-mint p-5 animate-pop"
        role="status"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-success text-success-foreground">
            <CircleCheck className="size-6" />
          </span>
          <div>
            <h3 className="text-lg font-extrabold text-navy">Thank you for shopping with us</h3>
            <p className="mt-1 text-sm text-navy">
              We have received your response. Once we verify your payment, we will ship your product
              immediately and keep you informed by email.
            </p>
            <p className="mt-2 text-sm font-semibold text-muted-foreground" aria-live="polite">
              Taking you back to the home page in {Math.max(seconds, 0)}s…{" "}
              <button
                type="button"
                onClick={() => navigate({ to: "/" })}
                className="font-semibold text-primary underline-offset-2 hover:underline"
              >
                Go now
              </button>
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-4">
      <div className="rounded-xl border border-primary/20 bg-sky p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-navy">
          <Landmark className="size-4 text-primary" /> Transfer to this account
        </p>
        <dl className="mt-3 divide-y divide-border/70 overflow-hidden rounded-lg border border-border bg-background">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {row.label}
              </dt>
              <dd className="flex items-center gap-2">
                <span className="font-mono text-sm font-semibold text-navy">{row.value}</span>
                {row.copyValue && (
                  <button
                    type="button"
                    onClick={() => copy(row.label, row.copyValue!)}
                    aria-label={`Copy ${row.label}`}
                    className="grid size-7 place-items-center rounded-md border border-border text-muted-foreground hover:border-primary hover:text-primary"
                  >
                    <Copy className="size-3.5" />
                  </button>
                )}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 rounded-lg bg-mint p-2.5 text-xs font-semibold text-accent-foreground">
          Your Order ID: <span className="font-mono">{orderRef}</span> — {store.bank.referenceNote}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-xl border border-border bg-canvas p-4"
      >
        <h3 className="text-sm font-bold text-navy">Confirm your transfer for verification</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Order ID <span className="font-mono font-semibold text-navy">{orderRef}</span> · Amount{" "}
          {totalLabel}
        </p>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="bt-name" className="text-sm font-semibold text-navy">
              Name used for the transfer
            </label>
            <input
              id="bt-name"
              value={payerName}
              onChange={(e) => setPayerName(e.target.value)}
              autoComplete="name"
              className={cn(
                "mt-1.5 h-11 w-full rounded-xl border bg-background px-3 text-navy outline-none focus:border-primary",
                errors["payerName"] ? "border-highlight" : "border-border",
              )}
            />
            {errors["payerName"] && (
              <p role="alert" className="mt-1 text-sm font-medium text-highlight">
                {errors["payerName"]}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="bt-ref" className="text-sm font-semibold text-navy">
              Transaction / reference number
            </label>
            <input
              id="bt-ref"
              value={transactionRef}
              onChange={(e) => setTransactionRef(e.target.value)}
              className={cn(
                "mt-1.5 h-11 w-full rounded-xl border bg-background px-3 text-navy outline-none focus:border-primary",
                errors["transactionRef"] ? "border-highlight" : "border-border",
              )}
            />
            {errors["transactionRef"] && (
              <p role="alert" className="mt-1 text-sm font-medium text-highlight">
                {errors["transactionRef"]}
              </p>
            )}
          </div>
        </div>

        <div className="mt-3">
          <label htmlFor="bt-file" className="text-sm font-semibold text-navy">
            Transfer screenshot
          </label>
          <input
            id="bt-file"
            type="file"
            accept="image/png,image/jpeg,.pdf,application/pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              setFileName(file ? file.name : "");
            }}
            className={cn(
              "mt-1.5 block w-full cursor-pointer rounded-xl border bg-background p-2.5 text-sm text-navy file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-primary-foreground",
              errors["file"] ? "border-highlight" : "border-border",
            )}
          />
          {errors["file"] ? (
            <p role="alert" className="mt-1 text-sm font-medium text-highlight">
              {errors["file"]}
            </p>
          ) : fileName ? (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-success">
              <Check className="size-4" /> {fileName}
            </p>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">
              PNG, JPG or PDF screenshot of your bank transfer.
            </p>
          )}
        </div>

        <div className="mt-3">
          <label htmlFor="bt-note" className="text-sm font-semibold text-navy">
            Additional details <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <textarea
            id="bt-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={300}
            className="mt-1.5 w-full resize-y rounded-xl border border-border bg-background p-3 text-sm text-navy outline-none focus:border-primary"
          />
        </div>

        <button
          type="submit"
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-success text-base font-bold text-success-foreground hover:bg-success/90"
        >
          <Upload className="size-5" /> Submit transfer details
        </button>
        <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3.5" /> We verify transfers within one business day.
        </p>
      </form>
    </div>
  );
}
