import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { profile } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { SplitShare } from "./split-share";

const TODAY = "2026-11-30";
const FRIENDS = [
  { id: "f-1", name: "Amit", owes: "0.00" },
  { id: "f-2", name: "Rahul", owes: "190.00" },
];

function statement(f = FRIENDS[1]): Schemas["FriendStatement"] {
  return {
    friend: { id: f.id, name: f.name },
    items: [
      {
        split_id: "s-1",
      expense_id: "e-1",
        spent_on: "2026-11-05",
        category: "Food › Lunch",
        note: "Thali",
        total: "300.00",
        share: "150.00",
        paid: false,
        direction: "they_owe",
      },
      {
        split_id: "s-2",
      expense_id: "e-2",
        spent_on: "2026-11-20",
        category: "Travel › Metro",
        note: null,
        total: "80.00",
        share: "40.00",
        paid: false,
        direction: "they_owe",
      },
    ],
    total_share: "190.00",
    total_paid: "0.00",
    i_owe: "0.00",
    net: "190.00",
    linked: false,
    pay_to: null,
  };
}

function mockApi(friends = FRIENDS, empty = false, me = profile()) {
  const asked: string[] = [];
  server.use(
    http.get(`${API}/v1/me`, () => HttpResponse.json(me)),
    http.get(`${API}/v1/friends`, () => HttpResponse.json(friends)),
    http.get(`${API}/v1/friends/:id/statement`, ({ params, request }) => {
      const q = new URL(request.url).searchParams;
      asked.push(`${params.id} ${q.get("from")}..${q.get("to")}`);
      const s = statement(friends.find((f) => f.id === params.id));
      return HttpResponse.json(empty ? { ...s, items: [], total_share: "0.00" } : s);
    }),
    http.put(`${API}/v1/splits/:id/paid`, async ({ params, request }) => {
      asked.push(`paid ${params.id} ${JSON.stringify(await request.json())}`);
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${API}/v1/friends/:id/settle`, ({ params, request }) => {
      const q = new URL(request.url).searchParams;
      asked.push(`settle ${params.id} ${q.get("from")}..${q.get("to")}`);
      return HttpResponse.json(statement());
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

  it("shows what each friend still owes in the picker", async () => {
    mockApi();
    renderWithProviders(<SplitShare today={TODAY} />);
    expect(await screen.findByRole("option", { name: "Rahul · owes ₹190.00" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Amit" })).toBeInTheDocument();
  });

  it("marks one share as paid", async () => {
    const asked = mockApi();
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    await user.selectOptions(await screen.findByLabelText(/friend/i), "f-2");
    await user.click(await screen.findByRole("button", { name: /mark 5 nov food › lunch as paid/i }));
    await waitFor(() => expect(asked).toContain('paid s-1 {"paid":true}'));
  });

  it("settles everything in the period at once", async () => {
    const asked = mockApi();
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    await user.selectOptions(await screen.findByLabelText(/friend/i), "f-2");
    await user.click(await screen.findByRole("button", { name: /rahul paid it all back/i }));
    await waitFor(() => expect(asked).toContain("settle f-2 2026-11-01..2026-11-30"));
  });
});

describe("Split & share with paid shares", () => {
  function mockPaid(allPaid: boolean) {
    const s = statement();
    const items = s.items.map((i, n) => ({ ...i, paid: allPaid || n === 0 }));
    const asked: string[] = [];
    server.use(
      http.get(`${API}/v1/me`, () => HttpResponse.json(profile())),
      http.get(`${API}/v1/friends`, () => HttpResponse.json([FRIENDS[1]])),
      http.get(`${API}/v1/friends/:id/statement`, () =>
        HttpResponse.json({
          ...s,
          items,
          total_share: allPaid ? "0.00" : "40.00",
          total_paid: allPaid ? "190.00" : "150.00",
        }),
      ),
      http.put(`${API}/v1/splits/:id/paid`, async ({ params, request }) => {
        asked.push(`paid ${params.id} ${JSON.stringify(await request.json())}`);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    return asked;
  }

  it("shows paid shares as paid, and sends only what is still owed", async () => {
    mockPaid(false);
    renderWithProviders(<SplitShare today={TODAY} />);
    const list = await screen.findByRole("list", { name: /what rahul owes/i });
    const [first, second] = within(list).getAllByRole("listitem");
    expect(within(first).getByText(/paid ✓/i)).toBeInTheDocument();
    expect(within(second).queryByText(/paid ✓/i)).not.toBeInTheDocument();
    expect(screen.getByText(/still owes: ₹40.00/i)).toBeInTheDocument();
    expect(screen.getByText(/paid back: ₹150.00/i)).toBeInTheDocument();

    const href = screen.getByRole("link", { name: /whatsapp/i }).getAttribute("href")!;
    const text = decodeURIComponent(href.split("text=")[1]);
    expect(text).not.toContain("Food › Lunch");
    expect(text).toContain("Travel › Metro");
    expect(text).toContain("Total: ₹40.00");
  });

  it("can undo a share marked paid by mistake", async () => {
    const asked = mockPaid(false);
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    await user.click(await screen.findByRole("button", { name: /mark 5 nov food › lunch as not paid/i }));
    await waitFor(() => expect(asked).toContain('paid s-1 {"paid":false}'));
  });

  it("says all paid up and offers nothing to send", async () => {
    mockPaid(true);
    renderWithProviders(<SplitShare today={TODAY} />);
    expect(await screen.findByText(/all paid up/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /whatsapp/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /paid it all back/i })).not.toBeInTheDocument();
  });
});

describe("Split & share: getting paid back", () => {
  it("adds my UPI pay link to the WhatsApp message", async () => {
    mockApi(FRIENDS, false, profile({ display_name: "Raman", upi_id: "raman@okaxis" }));
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    await user.selectOptions(await screen.findByLabelText(/friend/i), "f-2");
    const link = await screen.findByRole("link", { name: /send to rahul on whatsapp/i });
    await waitFor(() => {
      const text = decodeURIComponent(link.getAttribute("href")!.split("text=")[1]);
      expect(text).toContain(`Pay by UPI: ${window.location.origin}/pay?pa=raman%40okaxis&pn=Raman&am=190.00`);
    });
  });

  it("suggests adding a UPI ID when none is saved", async () => {
    mockApi();
    renderWithProviders(<SplitShare today={TODAY} />);
    const hint = await screen.findByText(/add your upi id/i);
    expect(hint.closest("p")!.querySelector("a")).toHaveAttribute("href", "/settings");
  });
});
