import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { CATEGORIES, expense } from "@/test/fixtures";
import { renderWithProviders, UNDO_MS } from "@/test/render";
import { API, server } from "@/test/server";
import { ExpenseTracker } from "./expense-tracker";

const TODAY = "2026-11-30";

function mockApi(
  expenses = [
    expense({
      id: "e-1",
      category_id: "c-lunch",
      amount: "150.00",
      note: "Thali",
    }),
    expense({
      id: "e-2",
      category_id: "c-metro",
      amount: "40.00",
      spent_on: "2026-11-29",
      payment_mode: "cash",
    }),
  ],
) {
  const ranges: string[] = [];
  server.use(
    http.get(`${API}/v1/categories`, () => HttpResponse.json(CATEGORIES)),
    http.get(`${API}/v1/friends`, () =>
      HttpResponse.json([
        { id: "f-1", name: "Amit", owes: "0.00" },
        { id: "f-2", name: "Rahul Sharma", owes: "0.00" },
      ]),
    ),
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
    expect(
      screen.getByRole("heading", { name: "November 2026" }),
    ).toBeInTheDocument();

    const list = await screen.findByRole("list", { name: /expenses/i });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Food › Lunch");
    expect(items[0]).toHaveTextContent("Thali");
    expect(items[0]).toHaveTextContent("₹150.00");
    expect(items[1]).toHaveTextContent("Travel › Metro");
    expect(items[1]).toHaveTextContent("Cash");
    expect(items[0]).toHaveTextContent("Today · UPI");
    expect(items[1]).toHaveTextContent("Yesterday · Cash");

    expect(screen.getByText("₹190.00")).toBeInTheDocument();
    expect(ranges).toContain("2026-11-01..2026-11-30");
  });

  it("moves between months", async () => {
    const ranges = mockApi();
    const { user } = renderWithProviders(<ExpenseTracker today={TODAY} />);
    await screen.findByRole("list", { name: /expenses/i });
    await user.click(screen.getByRole("button", { name: /previous month/i }));
    expect(
      screen.getByRole("heading", { name: "October 2026" }),
    ).toBeInTheDocument();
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
    await user.selectOptions(
      screen.getByLabelText(/all categories/i),
      "c-metro",
    );
    await user.type(screen.getByLabelText(/amount/i), "45.50");
    await user.click(screen.getByRole("radio", { name: "Cash" }));
    await user.type(screen.getByLabelText(/note/i), "Office");
    await user.click(screen.getByRole("button", { name: /add expense/i }));

    await waitFor(() =>
      expect(posted).toEqual({
        category_id: "c-metro",
        amount: "45.50",
        spent_on: TODAY,
        payment_mode: "cash",
        note: "Office",
        splits: [],
      }),
    );
    await waitFor(() =>
      expect(screen.getByLabelText(/amount/i)).toHaveValue(null),
    );
  });

  it("puts your most-used categories first as one-tap chips", async () => {
    mockApi([
      expense({ id: "a", category_id: "c-metro" }),
      expense({ id: "b", category_id: "c-metro" }),
      expense({ id: "c", category_id: "c-dinner" }),
    ]);
    renderWithProviders(<ExpenseTracker today={TODAY} />);
    const group = await screen.findByRole("radiogroup", { name: /category/i });
    await waitFor(() =>
      expect(
        within(group)
          .getAllByRole("radio")
          .map(
            (r) =>
              r.getAttribute("aria-label") ?? r.closest("label")?.textContent,
          ),
      ).toEqual(expect.arrayContaining(["Metro", "Dinner", "Lunch"])),
    );
    const names = within(group)
      .getAllByRole("radio")
      .map((r) => r.closest("label")?.textContent);
    expect(names.slice(0, 2)).toEqual(["Metro", "Dinner"]);
    expect(within(group).getByRole("radio", { name: "Metro" })).toBeChecked();
  });

  it("adds an expense in three taps: amount, category, add", async () => {
    mockApi();
    let posted: Record<string, unknown> | undefined;
    server.use(
      http.post(`${API}/v1/expenses`, async ({ request }) => {
        posted = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(expense(), { status: 201 });
      }),
    );
    const { user } = renderWithProviders(<ExpenseTracker today={TODAY} />);
    await user.type(await screen.findByLabelText(/amount/i), "60");
    await user.click(await screen.findByRole("radio", { name: "Metro" }));
    await user.click(screen.getByRole("button", { name: /add expense/i }));
    await waitFor(() =>
      expect(posted).toMatchObject({
        category_id: "c-metro",
        amount: "60",
        spent_on: TODAY,
        payment_mode: "upi",
      }),
    );
  });

  it("logs for today unless you change the date", async () => {
    mockApi();
    let posted: Record<string, unknown> | undefined;
    server.use(
      http.post(`${API}/v1/expenses`, async ({ request }) => {
        posted = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(expense(), { status: 201 });
      }),
    );
    const { user } = renderWithProviders(<ExpenseTracker today={TODAY} />);
    expect(screen.queryByLabelText(/^date$/i)).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /today.*change date/i }),
    );
    const date = screen.getByLabelText(/^date$/i);
    await user.clear(date);
    await user.type(date, "2026-11-28");
    await user.type(screen.getByLabelText(/amount/i), "99");
    await screen.findByRole("radio", { name: "Lunch" });
    await user.click(screen.getByRole("button", { name: /add expense/i }));
    await waitFor(() =>
      expect(posted).toMatchObject({ spent_on: "2026-11-28" }),
    );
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
    await user.click(
      within(list).getAllByRole("button", { name: /delete/i })[0],
    );
    await waitFor(() => expect(deleted).toBe("e-1"));
  });

  it("hides a deleted expense at once and lets you undo it", async () => {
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
    await user.click(
      within(list).getAllByRole("button", { name: /delete/i })[0],
    );
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() =>
      expect(
        within(screen.getByRole("list", { name: /expenses/i })).getAllByRole(
          "listitem",
        ),
      ).toHaveLength(2),
    );
    await new Promise((r) => setTimeout(r, UNDO_MS + 100));
    expect(deleted).toBe("");
  });

  it("shows who owes what on a split expense", async () => {
    mockApi([
      expense({
        amount: "300.00",
        splits: [
          {
            friend_id: "f-2",
            friend_name: "Rahul Sharma",
            amount: "150.00",
            paid: false,
          },
          {
            friend_id: "f-1",
            friend_name: "Amit",
            amount: "50.00",
            paid: true,
          },
        ],
      }),
    ]);
    renderWithProviders(<ExpenseTracker today={TODAY} />);
    const list = await screen.findByRole("list", { name: /expenses/i });
    expect(
      within(list).getByText(/rahul sharma owes ₹150.00/i),
    ).toBeInTheDocument();
    expect(within(list).getByText(/amit paid ₹50.00 ✓/i)).toBeInTheDocument();
  });
});

describe("Splitting an expense", () => {
  function capturePost() {
    const posted: unknown[] = [];
    server.use(
      http.post(`${API}/v1/expenses`, async ({ request }) => {
        posted.push(await request.json());
        return HttpResponse.json(expense(), { status: 201 });
      }),
    );
    return posted;
  }

  async function openSplit() {
    mockApi();
    const posted = capturePost();
    const r = renderWithProviders(<ExpenseTracker today={TODAY} />);
    await screen.findByRole("option", { name: "Lunch" });
    await r.user.type(screen.getByLabelText(/amount/i), "300");
    await r.user.click(
      screen.getByRole("checkbox", { name: /split with friends/i }),
    );
    return { ...r, posted };
  }

  it("is hidden until switched on", async () => {
    mockApi();
    renderWithProviders(<ExpenseTracker today={TODAY} />);
    await screen.findByRole("option", { name: "Lunch" });
    expect(
      screen.getByRole("checkbox", { name: /split with friends/i }),
    ).not.toBeChecked();
    expect(screen.queryByLabelText(/friend's name/i)).not.toBeInTheDocument();
  });

  it("suggests friends already used, so names stay the same", async () => {
    await openSplit();
    const input = screen.getByLabelText(/friend's name/i);
    const list = document.getElementById(input.getAttribute("list")!)!;
    await waitFor(() =>
      expect([...list.querySelectorAll("option")].map((o) => o.value)).toEqual([
        "Amit",
        "Rahul Sharma",
      ]),
    );
  });

  it("splits equally with me by default and sends each friend's share", async () => {
    const { user, posted } = await openSplit();
    await user.type(
      screen.getByLabelText(/friend's name/i),
      "Rahul Sharma{Enter}",
    );
    expect(screen.getByLabelText(/rahul sharma's share/i)).toHaveValue(150);
    expect(screen.getByText(/your part: ₹150.00/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /add expense/i }));
    await waitFor(() =>
      expect(posted).toEqual([
        expect.objectContaining({
          amount: "300",
          splits: [{ friend_name: "Rahul Sharma", amount: "150.00" }],
        }),
      ]),
    );
  });

  it("uses the saved spelling when a known name is typed differently", async () => {
    const { user } = await openSplit();
    const input = screen.getByLabelText(/friend's name/i);
    const list = document.getElementById(input.getAttribute("list")!)!;
    await waitFor(() =>
      expect(list.querySelectorAll("option")).toHaveLength(2),
    );
    await user.type(screen.getByLabelText(/friend's name/i), "  amit {Enter}");
    expect(screen.getByLabelText(/^amit's share/i)).toBeInTheDocument();
  });

  it("shares among everyone, or lets friends owe the whole amount", async () => {
    const { user } = await openSplit();
    await user.type(screen.getByLabelText(/friend's name/i), "Amit{Enter}");
    await user.type(
      screen.getByLabelText(/friend's name/i),
      "Rahul Sharma{Enter}",
    );
    expect(screen.getByLabelText(/amit's share/i)).toHaveValue(100);
    await user.click(screen.getByRole("checkbox", { name: /include me/i }));
    expect(screen.getByLabelText(/amit's share/i)).toHaveValue(150);
    expect(screen.getByLabelText(/rahul sharma's share/i)).toHaveValue(150);
  });

  it("lets me change a share and remove a friend", async () => {
    const { user, posted } = await openSplit();
    await user.type(screen.getByLabelText(/friend's name/i), "Amit{Enter}");
    await user.type(
      screen.getByLabelText(/friend's name/i),
      "Rahul Sharma{Enter}",
    );
    const amit = screen.getByLabelText(/amit's share/i);
    await user.clear(amit);
    await user.type(amit, "200");
    await user.click(
      screen.getByRole("button", { name: /remove rahul sharma/i }),
    );
    await user.click(screen.getByRole("button", { name: /add expense/i }));
    await waitFor(() =>
      expect(posted).toEqual([
        expect.objectContaining({
          splits: [{ friend_name: "Amit", amount: "200" }],
        }),
      ]),
    );
  });

  it("does not add the same friend twice", async () => {
    const { user } = await openSplit();
    await user.type(screen.getByLabelText(/friend's name/i), "Amit{Enter}");
    await user.type(screen.getByLabelText(/friend's name/i), "AMIT{Enter}");
    expect(screen.getAllByLabelText(/amit's share/i)).toHaveLength(1);
  });
});
