import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { SplitShare } from "./split-share";

const TODAY = "2026-11-30";
const FRIENDS = [
  { id: "f-1", name: "Amit" },
  { id: "f-2", name: "Rahul" },
];

function statement(friend = FRIENDS[1]): Schemas["FriendStatement"] {
  return {
    friend,
    items: [
      {
        expense_id: "e-1",
        spent_on: "2026-11-05",
        category: "Food › Lunch",
        note: "Thali",
        total: "300.00",
        share: "150.00",
      },
      {
        expense_id: "e-2",
        spent_on: "2026-11-20",
        category: "Travel › Metro",
        note: null,
        total: "80.00",
        share: "40.00",
      },
    ],
    total_share: "190.00",
  };
}

function mockApi(friends = FRIENDS, empty = false) {
  const asked: string[] = [];
  server.use(
    http.get(`${API}/v1/friends`, () => HttpResponse.json(friends)),
    http.get(`${API}/v1/friends/:id/statement`, ({ params, request }) => {
      const q = new URL(request.url).searchParams;
      asked.push(`${params.id} ${q.get("from")}..${q.get("to")}`);
      const s = statement(friends.find((f) => f.id === params.id));
      return HttpResponse.json(empty ? { ...s, items: [], total_share: "0.00" } : s);
    }),
  );
  return asked;
}

describe("Split & share", () => {
  it("explains how friends get here before any split", async () => {
    mockApi([]);
    renderWithProviders(<SplitShare today={TODAY} />);
    expect(await screen.findByText(/split an expense on the expenses page/i)).toBeInTheDocument();
  });

  it("shows this month's statement for the chosen friend", async () => {
    const asked = mockApi();
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    const friend = await screen.findByLabelText(/friend/i);
    await waitFor(() => expect(within(friend).getAllByRole("option")).toHaveLength(2));
    await user.selectOptions(friend, "f-2");

    const list = await screen.findByRole("list", { name: /what rahul owes/i });
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("5 Nov");
    expect(items[0]).toHaveTextContent("Food › Lunch");
    expect(items[0]).toHaveTextContent("Thali");
    expect(items[0]).toHaveTextContent("₹150.00 of ₹300.00");
    expect(screen.getByText(/total: ₹190.00/i)).toBeInTheDocument();
    expect(asked).toContain("f-2 2026-11-01..2026-11-30");
  });

  it("can show just today, or last month", async () => {
    const asked = mockApi();
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    const period = await screen.findByLabelText(/period/i);
    await user.selectOptions(period, "today");
    await waitFor(() => expect(asked).toContain("f-1 2026-11-30..2026-11-30"));
    await user.selectOptions(period, "last-month");
    await waitFor(() => expect(asked).toContain("f-1 2026-10-01..2026-10-31"));
  });

  it("sends the statement on WhatsApp", async () => {
    mockApi();
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    await user.selectOptions(await screen.findByLabelText(/friend/i), "f-2");
    const link = await screen.findByRole("link", { name: /send to rahul on whatsapp/i });
    const href = link.getAttribute("href")!;
    expect(href).toMatch(/^https:\/\/wa\.me\/\?text=/);
    const text = decodeURIComponent(href.split("text=")[1]);
    expect(text).toContain("Hi Rahul");
    expect(text).toContain("(November 2026)");
    expect(text).toContain("• 5 Nov · Food › Lunch (Thali): ₹150.00 of ₹300.00");
    expect(text).toContain("Total: ₹190.00");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("has nothing to send when the friend owes nothing in that period", async () => {
    mockApi(FRIENDS, true);
    renderWithProviders(<SplitShare today={TODAY} />);
    expect(await screen.findByText(/nothing to share/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /whatsapp/i })).not.toBeInTheDocument();
  });
});
