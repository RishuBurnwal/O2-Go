import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { routeTree } from "@/routeTree.gen";

const orders = [
  {
    id: 1,
    reference: "O2G-2026-AAAAAA",
    status: "confirmed",
    paymentMethod: "card-credit",
    paymentStatus: "paid",
    paymentOrderId: "PP-1",
    paymentCaptureId: "CAP-1",
    customerName: "Alice Green",
    customerEmail: "alice@example.com",
    customerPhone: "5550001111",
    shippingAddress: { line1: "1 Green St", city: "Austin", state: "TX", zip: "78701" },
    delivery: {},
    rx: {},
    subtotalCents: 100000,
    shippingCents: 0,
    taxCents: 0,
    totalCents: 100000,
    notes: "",
    createdAt: "2026-12-17 10:00:00",
    updatedAt: "2026-12-17 10:00:00",
    items: [{ id: 1, kind: "product", ref: "inogen-rove-6", name: "Inogen Rove 6", qty: 1, unitPriceCents: 100000, lineTotalCents: 100000, meta: {} }],
  },
  {
    id: 2,
    reference: "O2G-2026-BBBBBB",
    status: "pending",
    paymentMethod: "bank-transfer",
    paymentStatus: "pending",
    paymentOrderId: "",
    paymentCaptureId: "",
    customerName: "Bob Yellow",
    customerEmail: "bob@example.com",
    customerPhone: "5550002222",
    shippingAddress: { line1: "2 Yellow St", city: "Dallas", state: "TX", zip: "75201" },
    delivery: {},
    rx: {},
    subtotalCents: 50000,
    shippingCents: 0,
    taxCents: 0,
    totalCents: 50000,
    notes: "",
    createdAt: "2026-12-17 11:00:00",
    updatedAt: "2026-12-17 11:00:00",
    items: [],
  },
  {
    id: 3,
    reference: "O2G-2026-CCCCCC",
    status: "error",
    paymentMethod: "card-credit",
    paymentStatus: "failed",
    paymentOrderId: "",
    paymentCaptureId: "",
    customerName: "Carol Red",
    customerEmail: "carol@example.com",
    customerPhone: "5550003333",
    shippingAddress: { line1: "3 Red St", city: "Houston", state: "TX", zip: "77001" },
    delivery: {},
    rx: {},
    subtotalCents: 75000,
    shippingCents: 0,
    taxCents: 0,
    totalCents: 75000,
    notes: "",
    createdAt: "2026-12-17 12:00:00",
    updatedAt: "2026-12-17 12:00:00",
    items: [],
  },
];

const products = [
  {
    slug: "inogen-rove-6",
    name: "Inogen Rove 6",
    brand: "inogen",
    type: "Portable",
    price: 1000,
    image: "/img/rove6.png",
    gallery: [],
    tagline: "",
    short: "",
    weight: 5,
    settings: "1-6",
    maxSetting: 6,
    battery: "8-cell",
    batteryHours: 8,
    warranty: "3 years",
    noise: "38 dBA",
    faa: true,
    sku: "IN-ROVE6",
    delivery: "",
    dimensions: "",
    bestFor: [],
    included: [],
    batteryOptions: [],
  },
];

const users = [
  { id: 1, name: "Alice", email: "alice@example.com", phone: "5550001111", role: "customer", status: "active", createdAt: "2026-12-17 10:00:00" },
];

let fetchMock: ReturnType<typeof vi.fn>;

function mockResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body };
}

beforeEach(() => {
  window.localStorage.setItem("o2go_admin_token", "test-token");
  fetchMock = vi.fn(async (url: string) => {
    if (url.includes("/api/admin/me")) return mockResponse({ ok: true, username: "admin" });
    if (url.includes("/api/admin/orders")) return mockResponse({ orders });
    if (url.includes("/api/admin/products")) return mockResponse({ products });
    if (url.includes("/api/admin/accessories")) return mockResponse({ accessories: [] });
    if (url.includes("/api/admin/users")) return mockResponse({ users });
    return mockResponse({});
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

async function renderAt(path: string) {
  const queryClient = new QueryClient();
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient },
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
  });
  return router;
}

describe("Admin panel routes", () => {
  it("redirects unauthenticated users from /admin/dashboard to the login page", async () => {
    window.localStorage.clear();
    fetchMock.mockImplementation(async () => mockResponse({ error: "Please sign in to continue." }, false, 401));
    await renderAt("/admin/dashboard");

    await waitFor(() => {
      expect(screen.getByText("Admin sign in")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: /sign in/i })).toBeTruthy();
  });

  it("renders the orders page with colour-coded statuses and filter buttons", async () => {
    await renderAt("/admin/orders");

    await waitFor(() => {
      expect(screen.getByText("O2G-2026-AAAAAA")).toBeTruthy();
    });
    expect(screen.getByText("O2G-2026-BBBBBB")).toBeTruthy();
    expect(screen.getByText("O2G-2026-CCCCCC")).toBeTruthy();

    // Colour legend + filter controls.
    expect(screen.getByText(/green = confirmed/i)).toBeTruthy();
    expect(screen.getByText(/yellow = pending/i)).toBeTruthy();
    expect(screen.getByText(/red = cancelled/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /all orders/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^confirmed/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^pending/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /failed \/ cancelled/i })).toBeTruthy();
  });

  it("renders the products and users admin pages from the API", async () => {
    const router = await renderAt("/admin/products");
    await waitFor(() => {
      expect(screen.getByText("Inogen Rove 6")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: /add product/i })).toBeTruthy();
    await router.navigate({ to: "/admin/users" });

    await waitFor(() => {
      expect(screen.getByText("alice@example.com")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: /add customer/i })).toBeTruthy();
  });
});
