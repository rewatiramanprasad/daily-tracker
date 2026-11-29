import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { CATEGORIES, expense } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { ExpenseTracker } from "./expense-tracker";

const TODAY = "2026-11-30";

function mockApi(expenses = [
  expense({ id: "e-1", category_id: "c-lunch", amount: "150.00", note: "Thali" }),
  expense({ id: "e-2", category_id: "c-metro", amount: "40.00", spent_on: "2026-11-29", payment_mode: "cash" }),
]) {
  const ranges: string[] = [];
  server.use(
    http.get(`${API}/v1/categories`, () => HttpResponse.json(CATEGORIES)),
    http.get(`${API}/v1/expenses`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      ranges.push(`${q.get("from")}..${q.get("to")}`);
      return HttpResponse.json(q.get("from") === "2026-11-01" ? expenses : []);
    }),
  );
  return ranges;
}

describe("ExpenseTracker", () => {
  it("shows this month's expenses with category names and the total", async () => {
    const ranges = mockApi();
    renderWithProviders(<ExpenseTracker today={TODAY} />);
    expect(screen.getByRole("heading", { name: "November 2026" })).toBeInTheDocument();

    const list = await screen.findByRole("list", { name: /expenses/i });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Food › Lunch");
    expect(items[0]).toHaveTextContent("Thali");
    expect(items[0]).toHaveTextContent("₹150.00");
    expect(items[1]).toHaveTextContent("Travel › Metro");
    expect(items[1]).toHaveTextContent("Cash");

    expect(screen.getByText("₹190.00")).toBeInTheDocument();
    expect(ranges).toContain("2026-11-01..2026-11-30");
  });

  it("moves between months", async () => {
    const ranges = mockApi();
    const { user } = renderWithProviders(<ExpenseTracker today={TODAY} />);
    await screen.findByRole("list", { name: /expenses/i });
    await user.click(screen.getByRole("button", { name: /previous month/i }));
    expect(screen.getByRole("heading", { name: "October 2026" })).toBeInTheDocument();
    expect(await screen.findByText(/no expenses/i)).toBeInTheDocument();
    expect(ranges).toContain("2026-10-01..2026-10-31");
  });

  it("does not go past the current month", async () => {
    mockApi();
    renderWithProviders(<ExpenseTracker today={TODAY} />);
    expect(screen.getByRole("button", { name: /next month/i })).toBeDisabled();
  });

  it("adds an expense", async () => {
    mockApi();
    let posted: unknown;
    server.use(
      http.post(`${API}/v1/expenses`, async ({ request }) => {
        posted = await request.json();
        return HttpResponse.json(expense(), { status: 201 });
      }),
    );
    const { user } = renderWithProviders(<ExpenseTracker today={TODAY} />);
    await screen.findByRole("option", { name: "Metro" });
    await user.selectOptions(screen.getByLabelText(/category/i), "c-metro");
    await user.type(screen.getByLabelText(/amount/i), "45.50");
    await user.selectOptions(screen.getByLabelText(/paid by/i), "cash");
    await user.type(screen.getByLabelText(/note/i), "Office");
    await user.click(screen.getByRole("button", { name: /add expense/i }));

    await waitFor(() =>
      expect(posted).toEqual({
        category_id: "c-metro",
        amount: "45.50",
        spent_on: TODAY,
        payment_mode: "cash",
        note: "Office",
      }),
    );
    await waitFor(() => expect(screen.getByLabelText(/amount/i)).toHaveValue(null));
  });

  it("deletes an expense", async () => {
    mockApi();
    let deleted = "";
    server.use(
      http.delete(`${API}/v1/expenses/:id`, ({ params }) => {
        deleted = String(params.id);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = renderWithProviders(<ExpenseTracker today={TODAY} />);
    const list = await screen.findByRole("list", { name: /expenses/i });
    await user.click(within(list).getAllByRole("button", { name: /delete/i })[0]);
    await waitFor(() => expect(deleted).toBe("e-1"));
  });
});
