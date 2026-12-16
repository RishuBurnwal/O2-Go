import { createFileRoute } from "@tanstack/react-router";
import { Crumbs } from "@/components/site/Blocks";
import { CheckoutForm } from "@/components/site/CheckoutForm";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout — Secure Order | O2 Go" },
      {
        name: "description",
        content:
          "Complete your O2 Go order securely. Free shipping, prescription verification and expert support for every portable oxygen concentrator.",
      },
      { property: "og:title", content: "Checkout — Secure Order | O2 Go" },
      {
        property: "og:description",
        content:
          "Secure checkout for portable oxygen concentrators. Payment authorized today, charged after we verify your prescription.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Checkout,
});

function Checkout() {
  return (
    <div className="container-x py-10">
      <Crumbs items={[{ label: "Checkout" }]} />

      <div className="mt-4 max-w-3xl animate-fade-up">
        <h1 className="text-3xl font-extrabold text-navy md:text-4xl">Checkout</h1>
        <span className="mt-3 block h-1 w-12 rounded-full bg-success" />
        <p className="mt-3 text-muted-foreground">
          Secure guest checkout. No account needed — we confirm your order and prescription by email.
        </p>
      </div>

      <CheckoutForm />
    </div>
  );
}
