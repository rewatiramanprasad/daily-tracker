import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { SpendingReport } from "./spending-report";

const TODAY = "2026-11-30";

const byCategory: Schemas["CategoryTotal"][] = [
  {
    category_id: "c-food",
    name: "Food",
    total: "340.00",
    subcategories: [
      { category_id: "c-lunch", name: "Lunch", total: "280.00" },
      { category_id: "c-bf", name: "Breakfast", total: "60.00" },
    ],
  },
  { category_id: "c-travel", name: "Travel", total: "60.00", subcategories: [] },
];

function mockApi(budgets: unknown[] = []) {
  const calls: string[] = [];
  server.use(
    http.get(`${API}/v1/budgets/status`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      calls.push(`budgets ${q.get("year")}-${q.get("month")}`);
      return HttpResponse.json(budgets);
    }),
    http.get(`${API}/v1/expenses/summary/monthly`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      calls.push(`monthly ${q.get("year")}-${q.get("month")}`);
      const empty = q.get("month") !== "11";
      return HttpResponse.json({
        year: Number(q.get("year")),
        month: Number(q.get("month")),
        total: empty ? "0.00" : "400.00",
        by_category: empty ? [] : byCategory,
      });
    }),
    http.get(`${API}/v1/expenses/summary/yearly`, ({ request }) => {
      const year = Number(new URL(request.url).searchParams.get("year"));
      calls.push(`yearly ${year}`);
      return HttpResponse.json({
        year,
        total: "1400.00",
        by_month: Array.from({ length: 12 }, (_, i) => ({
          month: i + 1,
          total: i === 0 ? "1000.00" : i === 10 ? "400.00" : "0.00",
        })),
        by_category: byCategory,
      });
    }),
  );
  return calls;
}

describe("SpendingReport", () => {
  it("shows this month's total with a category and subcategory breakdown", async () => {
    const calls = mockApi();
    renderWithProviders(<SpendingReport today={TODAY} />);
    expect(await screen.findByText("₹400.00")).toBeInTheDocument();
    const cats = screen.getByRole("list", { name: /by category/i });
    const food = within(cats).getAllByRole("listitem")[0];
    expect(food).toHaveTextContent("Food");
    expect(food).toHaveTextContent("₹340.00");
    expect(food).toHaveTextContent("85%");
    expect(food).toHaveTextContent("Lunch");
    expect(food).toHaveTextContent("₹280.00");
    expect(calls).toContain("monthly 2026-11");
  });

  it("says so when nothing was spent", async () => {
    mockApi();
    const { user } = renderWithProviders(<SpendingReport today={TODAY} />);
    await screen.findByText("₹400.00");
    await user.click(screen.getByRole("button", { name: /previous/i }));
    expect(await screen.findByText(/no spending/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "October 2026" })).toBeInTheDocument();
  });

  it("switches to the yearly view with all 12 months", async () => {
    const calls = mockApi();
    const { user } = renderWithProviders(<SpendingReport today={TODAY} />);
    await user.click(screen.getByRole("tab", { name: /year/i }));
    expect(screen.getByRole("tab", { name: /year/i })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("₹1,400.00")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "2026" })).toBeInTheDocument();

    const months = screen.getByRole("list", { name: /by month/i });
    const rows = within(months).getAllByRole("listitem");
    expect(rows).toHaveLength(12);
    expect(rows[0]).toHaveTextContent("Jan");
    expect(rows[0]).toHaveTextContent("₹1,000.00");
    expect(rows[10]).toHaveTextContent("Nov");
    expect(rows[10]).toHaveTextContent("₹400.00");
    expect(calls).toContain("yearly 2026");
  });

  it("does not go into the future", async () => {
    mockApi();
    const { user } = renderWithProviders(<SpendingReport today={TODAY} />);
    expect(screen.getByRole("button", { name: /next/i })).toBeDisabled();
    await user.click(screen.getByRole("tab", { name: /year/i }));
    expect(screen.getByRole("button", { name: /next/i })).toBeDisabled();
  });

  it("shows the month's budgets next to the breakdown", async () => {
    const calls = mockApi([
      {
        category_id: "c-food",
        name: "Food",
        limit: "300.00",
        spent: "340.00",
        remaining: "-40.00",
        percent: 100,
        status: "over",
      },
    ]);
    renderWithProviders(<SpendingReport today={TODAY} />);
    const list = await screen.findByRole("list", { name: /^budgets$/i });
    expect(list).toHaveTextContent("Over by ₹40.00");
    expect(calls).toContain("budgets 2026-11");
  });
});
