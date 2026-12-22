import { useState } from "react";
import { Copy, Landmark } from "lucide-react";
import { toast } from "sonner";
import { store, useCatalogVersion } from "@/lib/catalog";

type Props = {
  /** Called when the shopper clicks "Proceed order". */
  onProceed: () => void;
};

/**
 * Bank Transfer is a manual method: the shopper sees only the "Proceed order"
 * button here. Account details are shown on the confirmation page afterwards,
 * so nothing extra clutters the checkout form.
 */
export function BankTransferPanel({ onProceed }: Props) {
  useCatalogVersion();
  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={onProceed}
        className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-success text-lg font-bold text-success-foreground hover:bg-success/90"
      >
        <Landmark className="size-5" /> Proceed order
      </button>
    </div>
  );
}

/** Account details shown after a Bank Transfer order is placed. */
export function BankAccountDetails({
  orderRef,
  totalLabel,
}: {
  orderRef: string;
  totalLabel: string;
}) {
  useCatalogVersion();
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

  return (
    <div className="mt-5 rounded-xl border border-primary/20 bg-sky p-4 text-sm text-navy">
      <p className="flex items-center gap-2 font-bold text-navy">
        <Landmark className="size-4 text-primary" /> Bank transfer details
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
  );
}
