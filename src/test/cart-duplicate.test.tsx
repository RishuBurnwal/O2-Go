// @vitest-environment jsdom
import { StrictMode } from "react";
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, beforeEach } from "vitest";

import { AddOnsModal } from "@/components/site/AddOnsModal";
import { CartProvider, useCart } from "@/components/site/cart";
import { DuplicatePrompt } from "@/components/site/DuplicatePrompt";
import { products } from "@/lib/catalog";

type CartApi = ReturnType<typeof useCart>;
let api: CartApi;

function Probe() {
  api = useCart();
  return null;
}

const product = products[0]!;

const setup = () =>
  render(
    // StrictMode double-invokes state updaters, which is what caught the "Add more"
    // bug: a side effect inside a setState updater added the product twice.
    <StrictMode>
      <CartProvider>
        <Probe />
        <AddOnsModal />
        <DuplicatePrompt />
      </CartProvider>
    </StrictMode>,
  );

describe("delivery ZIP validation", () => {
  beforeEach(() => {
    setup();
  });

  it("rejects anything that is not exactly 5 digits", () => {
    act(() => {
      api.checkDelivery("1238764235");
    });

    expect(api.zip).toBe("12387");
    expect(api.delivery?.ok).toBe(false);
    expect(api.delivery?.message).toMatch(/5-digit ZIP code/);
  });

  it("accepts a 5-digit ZIP", () => {
    act(() => {
      api.checkDelivery("91203");
    });

    expect(api.delivery?.ok).toBe(true);
    expect(api.delivery?.message).toContain("91203");
  });
});

describe("re-adding a product already in the cart", () => {
  beforeEach(() => {
    setup();
  });

  it("adds the first time and opens the attachments step", () => {
    act(() => {
      expect(api.addProduct(product)).toBe(true);
    });
    expect(api.count).toBe(1);
    expect(api.dupPrompt).toBeNull();
    expect(screen.getByText("Complete your setup")).toBeTruthy();
  });

  it("asks instead of quietly bumping the quantity", () => {
    act(() => {
      api.addProduct(product);
    });
    act(() => {
      expect(api.addProduct(product)).toBe(false);
    });

    expect(api.count).toBe(1);
    expect(api.dupPrompt).not.toBeNull();
    expect(screen.getByText("Already in your cart")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add more" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue to cart" })).toBeTruthy();
  });

  it('adds exactly one more unit and shows attachments again on "Add more"', () => {
    act(() => {
      api.addProduct(product);
    });
    act(() => {
      api.addProduct(product);
    });
    act(() => {
      api.confirmAddMore();
    });

    expect(api.count).toBe(2);
    expect(api.dupPrompt).toBeNull();
    expect(screen.getByText("Complete your setup")).toBeTruthy();
    // The dialog must not fall back to the "nothing left to offer" state.
    expect(screen.queryByText(/Everything compatible is already in your cart/)).toBeNull();
    expect(screen.getAllByText(/^\+ \$/).length).toBeGreaterThan(0);
  });

  it('"Continue to cart" dismisses the prompt and opens the drawer', () => {
    act(() => {
      api.addProduct(product);
    });
    act(() => {
      api.addProduct(product);
    });
    act(() => {
      api.continueToCartFromDup();
    });

    expect(api.dupPrompt).toBeNull();
    expect(api.isOpen).toBe(true);
  });
});
