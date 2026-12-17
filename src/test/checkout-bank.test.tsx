// @vitest-environment jsdom
import { StrictMode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The confirmation screen links back to the shop; a plain anchor is enough here.
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

import { CartProvider, useCart } from "@/components/site/cart";
import { CheckoutForm } from "@/components/site/CheckoutForm";
import { products } from "@/lib/catalog";

const product = products[0]!;

type CartApi = ReturnType<typeof useCart>;
let api: CartApi;

function Probe() {
  api = useCart();
  return null;
}

const setValue = (id: string, value: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  fireEvent.change(el, { target: { value } });
};

const click = (id: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  fireEvent.click(el);
};

/** Fill every field the checkout form validates, using "send Rx later". */
const fillCheckoutForm = () => {
  setValue("co-email", "jane@example.com");
  setValue("co-firstname", "Jane");
  setValue("co-lastname", "Doe");
  setValue("co-line1", "12 Main St");
  setValue("co-city", "New York");
  setValue("co-state", "NY");
  setValue("co-zip", "10001");
  click("co-acknowledge");
  click("co-rx-later");
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  fetchMock = vi.fn(async (url: string, init?: { body?: string }) => {
    if (String(url).includes("/api/checkout/bank-transfer")) {
      let reference = "O2G-2026-BANK01";
      try {
        const body = JSON.parse(init?.body ?? "{}") as { reference?: string };
        if (body.reference) reference = body.reference;
      } catch {
        /* fall back to static reference */
      }
      return { ok: true, json: async () => ({ status: "pending", reference }) };
    }
    return { ok: true, json: async () => ({ demo: true, clientId: null }) };
  });
  vi.stubGlobal("fetch", fetchMock);
  // Await the async checkout-config effect so it settles inside act().
  await act(async () => {
    render(
      <StrictMode>
        <CartProvider>
          <Probe />
          <CheckoutForm />
        </CartProvider>
      </StrictMode>,
    );
  });
  act(() => {
    api.addProduct(product, { batteryLabel: "Standard Battery" });
  });
});

describe("bank transfer checkout", () => {
  it("shows only a Proceed order button, then confirms with bank details", async () => {
    fillCheckoutForm();
    click("pay-bank-transfer");

    // The bank panel must not dump account/upload forms into the checkout step.
    expect(screen.queryByText(/transfer to this account/i)).toBeNull();
    expect(screen.queryByLabelText(/transfer screenshot/i)).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /proceed order/i }));
    });

    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes("/api/checkout/bank-transfer")),
    ).toBe(true);
    expect(screen.getByText(/your order is confirmed/i)).toBeTruthy();
    expect(screen.getByText("Jane Doe")).toBeTruthy();
    expect(screen.getByText("12 Main St")).toBeTruthy();
    expect(screen.getByText("New York, NY 10001")).toBeTruthy();
    expect(screen.getAllByText(product.name).length).toBeGreaterThan(0);
    expect(screen.getByText("Bank Transfer")).toBeTruthy();
    // Account details appear on the confirmation, not before it.
    expect(screen.getByText(/bank transfer details/i)).toBeTruthy();
    expect(screen.getByText(/your order id:/i)).toBeTruthy();
    // The confirmation replaces the form; it must not fall back to the empty cart.
    expect(screen.queryByText("Your cart is empty")).toBeNull();
    expect(api.count).toBe(0);
  });

  it("blocks submission while the checkout form is incomplete", () => {
    click("pay-bank-transfer");
    fireEvent.click(screen.getByRole("button", { name: /proceed order/i }));

    expect(screen.queryByText(/your order is confirmed/i)).toBeNull();
    expect(screen.getByText(/please review the highlighted fields/i)).toBeTruthy();
  });

  it("never starts a card payment while Bank Transfer is selected", () => {
    fillCheckoutForm();
    click("pay-bank-transfer");
    const form = document.querySelector("form");
    if (!form) throw new Error("no checkout form");

    // Enter in a text field submits the surrounding checkout form.
    fireEvent.submit(form);

    const startedCard = fetchMock.mock.calls.some(([url]) =>
      String(url).includes("/api/checkout/paypal/create"),
    );
    expect(startedCard).toBe(false);
    expect(screen.queryByText(/your order is confirmed/i)).toBeNull();
  });
});
