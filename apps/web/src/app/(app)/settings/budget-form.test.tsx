import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { CATEGORIES } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { BudgetForm } from "./budget-form";

function mockApi(budgets = [{ category_id: "c-food", name: "Food", amount: "6000.00" }]) {
  const calls = { put: [] as unknown[], deleted: [] as string[] };
  server.use(
    http.get(`${API}/v1/categories`, () => HttpResponse.json(CATEGORIES)),
    http.get(`${API}/v1/budgets`, () => HttpResponse.json(budgets)),
    http.put(`${API}/v1/budgets/:id`, async ({ params, request }) => {
      calls.put.push({ id: params.id, ...((await request.json()) as object) });
      return HttpResponse.json({ category_id: params.id, name: "x", amount: "1" });
    }),
    http.delete(`${API}/v1/budgets/:id`, ({ params }) => {
      calls.deleted.push(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return calls;
}

describe("BudgetForm", () => {
  it("lists each top-level category with its current monthly limit", async () => {
    mockApi();
    renderWithProviders(<BudgetForm />);
    expect(await screen.findByLabelText("Food (₹ per month)")).toHaveValue(6000);
    expect(screen.getByLabelText("Travel (₹ per month)")).toHaveValue(null);
    expect(screen.queryByLabelText(/lunch/i)).not.toBeInTheDocument(); // top level only
  });

  it("saves new and changed limits", async () => {
    const calls = mockApi();
    const { user } = renderWithProviders(<BudgetForm />);
    const food = await screen.findByLabelText("Food (₹ per month)");
    await user.clear(food);
    await user.type(food, "7500");
    await user.type(screen.getByLabelText("Travel (₹ per month)"), "2000.50");
    await user.click(screen.getByRole("button", { name: /save budgets/i }));
    await waitFor(() =>
      expect(calls.put).toEqual(
        expect.arrayContaining([
          { id: "c-food", amount: "7500" },
          { id: "c-travel", amount: "2000.50" },
        ]),
      ),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
  });

  it("removes a budget when its box is cleared", async () => {
    const calls = mockApi();
    const { user } = renderWithProviders(<BudgetForm />);
    await user.clear(await screen.findByLabelText("Food (₹ per month)"));
    await user.click(screen.getByRole("button", { name: /save budgets/i }));
    await waitFor(() => expect(calls.deleted).toEqual(["c-food"]));
    expect(calls.put).toEqual([]);
  });

  it("does not resend unchanged limits", async () => {
    const calls = mockApi();
    const { user } = renderWithProviders(<BudgetForm />);
    await screen.findByLabelText("Food (₹ per month)");
    await user.click(screen.getByRole("button", { name: /save budgets/i }));
    expect(await screen.findByRole("status")).toHaveTextContent(/no changes/i);
    expect(calls.put).toEqual([]);
    expect(calls.deleted).toEqual([]);
  });

  it("shows API errors", async () => {
    mockApi();
    server.use(
      http.put(`${API}/v1/budgets/:id`, () =>
        HttpResponse.json({ detail: "Budgets are set on top-level categories" }, { status: 422 }),
      ),
    );
    const { user } = renderWithProviders(<BudgetForm />);
    await user.type(await screen.findByLabelText("Travel (₹ per month)"), "100");
    await user.click(screen.getByRole("button", { name: /save budgets/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("top-level");
  });
});

describe("Settings page", () => {
  it("includes a monthly budgets section", async () => {
    mockApi();
    server.use(http.get(`${API}/v1/me`, () => HttpResponse.json({})));
    const { default: SettingsPage } = await import("./page");
    renderWithProviders(<SettingsPage />);
    const section = screen.getByRole("heading", { name: /monthly budgets/i }).closest("section")!;
    expect(await within(section).findByLabelText("Food (₹ per month)")).toBeInTheDocument();
  });
});
