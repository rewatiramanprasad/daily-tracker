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
        claimed: false,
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
        claimed: false,
      },
    ],
    total_share: "190.00",
    total_paid: "0.00",
    i_owe: "0.00",
    net: "190.00",
    linked: false,
    pay_to: null,
    claim: null,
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

describe("Split & share: friends who joined", () => {
  const ADARSH = { id: "f-3", name: "Adarsh", owes: "600.00", i_owe: "200.00", linked: false };

  function mockLinked(linked: boolean) {
    const asked: string[] = [];
    const s = statement({ ...ADARSH, owes: "600.00" });
    server.use(
      http.get(`${API}/v1/me`, () => HttpResponse.json(profile({ display_name: "Raman" }))),
      http.get(`${API}/v1/friends`, () => HttpResponse.json([{ ...ADARSH, linked }])),
      http.get(`${API}/v1/friends/:id/statement`, () =>
        HttpResponse.json({
          ...s,
          items: [
            { ...s.items[0], share: "600.00", total: "1200.00" },
            ...(linked
              ? [{ ...s.items[1], split_id: "s-9", share: "200.00", total: "400.00", direction: "i_owe" }]
              : []),
          ],
          total_share: "600.00",
          i_owe: linked ? "200.00" : "0.00",
          net: linked ? "400.00" : "600.00",
          linked,
          pay_to: linked ? { name: "Adarsh", upi_id: "adarsh@okicici", upi_mobile: null } : null,
        }),
      ),
      http.post(`${API}/v1/friends/:id/invite`, ({ params }) => {
        asked.push(`invite ${params.id}`);
        return HttpResponse.json({ token: "tok_abc", expires_at: "2027-01-02T00:00:00Z" }, { status: 201 });
      }),
      http.delete(`${API}/v1/friends/:id/link`, ({ params }) => {
        asked.push(`unlink ${params.id}`);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    return asked;
  }

  it("invites a friend who hasn't joined yet, by WhatsApp", async () => {
    const asked = mockLinked(false);
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    await user.click(await screen.findByRole("button", { name: /invite adarsh to the app/i }));
    await waitFor(() => expect(asked).toContain("invite f-3"));
    const link = await screen.findByRole("link", { name: /send invite on whatsapp/i });
    const text = decodeURIComponent(link.getAttribute("href")!.split("text=")[1]);
    expect(text).toContain(`${window.location.origin}/join/tok_abc`);
    expect(text).toContain("you owe ₹600.00 so far");
    expect(text).toContain("— Raman");
  });

  it("shows a connected friend's splits both ways with the net balance", async () => {
    mockLinked(true);
    renderWithProviders(<SplitShare today={TODAY} />);
    expect(await screen.findByText(/connected/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /invite adarsh/i })).not.toBeInTheDocument();
    const list = await screen.findByRole("list", { name: /between you and adarsh/i });
    const [theyOwe, iOwe] = within(list).getAllByRole("listitem");
    expect(theyOwe).toHaveTextContent(/adarsh owes/i);
    expect(iOwe).toHaveTextContent(/you owe/i);
    // Only the person who paid can mark a share paid.
    expect(within(iOwe).queryByRole("button", { name: /paid/i })).not.toBeInTheDocument();
    expect(screen.getByText(/adarsh owes you ₹400.00 overall/i)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /adarsh · owes ₹400.00/i })).toBeInTheDocument();
  });

  it("offers UPI to pay a connected friend back when you owe them", async () => {
    server.use(
      http.get(`${API}/v1/me`, () => HttpResponse.json(profile())),
      http.get(`${API}/v1/friends`, () =>
        HttpResponse.json([{ id: "f-r", name: "Raman", owes: "0.00", i_owe: "600.00", linked: true }]),
      ),
      http.get(`${API}/v1/friends/:id/statement`, () =>
        HttpResponse.json({
          ...statement({ id: "f-r", name: "Raman", owes: "0.00" }),
          items: [{ ...statement().items[0], share: "600.00", direction: "i_owe" }],
          total_share: "0.00",
          i_owe: "600.00",
          net: "-600.00",
          linked: true,
          pay_to: { name: "Raman", upi_id: "raman@okaxis", upi_mobile: null },
        }),
      ),
    );
    renderWithProviders(<SplitShare today={TODAY} />);
    expect(await screen.findByText(/you owe raman ₹600.00 overall/i)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /raman · you owe ₹600.00/i })).toBeInTheDocument();
    const pay = screen.getByRole("link", { name: /pay raman ₹600.00 by upi/i });
    expect(pay.getAttribute("href")).toBe("upi://pay?pa=raman%40okaxis&pn=Raman&am=600.00&cu=INR&tn=Daily%20Tracker");
    expect(screen.queryByRole("link", { name: /whatsapp/i })).not.toBeInTheDocument();
  });

  it("can disconnect a friend", async () => {
    const asked = mockLinked(true);
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    await user.click(await screen.findByRole("button", { name: /disconnect adarsh/i }));
    await user.click(await screen.findByRole("button", { name: /yes, disconnect/i }));
    await waitFor(() => expect(asked).toContain("unlink f-3"));
  });
});

describe("Split & share: I've paid", () => {
  const RAMAN = { id: "f-r", name: "Raman", owes: "0.00", i_owe: "600.00", linked: true, claim_pending: false };
  const ADARSH = { id: "f-a", name: "Adarsh", owes: "600.00", i_owe: "0.00", linked: true, claim_pending: true };

  function owedStatement(
    f: { id: string; name: string; owes: string },
    claim: Schemas["FriendStatement"]["claim"],
    direction: "i_owe" | "they_owe",
  ): Schemas["FriendStatement"] {
    const s = statement(f);
    return {
      ...s,
      items: [{ ...s.items[0], share: "600.00", direction, claimed: !!claim }],
      total_share: direction === "they_owe" ? "600.00" : "0.00",
      i_owe: direction === "i_owe" ? "600.00" : "0.00",
      net: direction === "i_owe" ? "-600.00" : "600.00",
      linked: true,
      pay_to: { name: f.name, upi_id: "x@okaxis", upi_mobile: null },
      claim,
    };
  }

  function mockClaims(view: "debtor" | "creditor", claim: Schemas["FriendStatement"]["claim"] = null) {
    const asked: string[] = [];
    const f = view === "debtor" ? RAMAN : ADARSH;
    const direction = view === "debtor" ? "i_owe" : "they_owe";
    server.use(
      http.get(`${API}/v1/me`, () => HttpResponse.json(profile())),
      http.get(`${API}/v1/friends`, () => HttpResponse.json([f])),
      http.get(`${API}/v1/friends/:id/statement`, () => HttpResponse.json(owedStatement(f, claim, direction))),
      http.post(`${API}/v1/friends/:id/claim`, async ({ params, request }) => {
        asked.push(`claim ${params.id} ${JSON.stringify(await request.json())}`);
        return HttpResponse.json(owedStatement(f, { amount: "600.00", utr: null, by: "me" }, direction));
      }),
      http.post(`${API}/v1/friends/:id/claim/:action`, ({ params }) => {
        asked.push(`${params.action} ${params.id}`);
        return HttpResponse.json(owedStatement(f, null, direction));
      }),
    );
    return asked;
  }

  it("after paying by UPI, asks if it went through and tells Raman", async () => {
    const asked = mockClaims("debtor");
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    await user.click(await screen.findByRole("link", { name: /pay raman ₹600.00 by upi/i }));
    expect(await screen.findByText(/did the payment go through/i)).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: /upi ref/i }), "432112345678");
    await user.click(screen.getByRole("button", { name: /yes, i've paid ₹600.00/i }));
    await waitFor(() => expect(asked).toEqual(['claim f-r {"utr":"432112345678"}']));
  });

  it("can say I've paid without the UPI button too", async () => {
    const asked = mockClaims("debtor");
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    await user.click(await screen.findByRole("button", { name: /i've already paid/i }));
    await user.click(screen.getByRole("button", { name: /yes, i've paid ₹600.00/i }));
    await waitFor(() => expect(asked).toEqual(["claim f-r {}"]));
  });

  it("shows the claim waiting for Raman while he hasn't confirmed", async () => {
    mockClaims("debtor", { amount: "600.00", utr: null, by: "me" });
    renderWithProviders(<SplitShare today={TODAY} />);
    expect(await screen.findByText(/waiting for raman to confirm ₹600.00/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /pay raman/i })).not.toBeInTheDocument();
    expect(screen.getByText("⏳ Waiting")).toBeInTheDocument();
  });

  it("Raman sees the claim and confirms it", async () => {
    const asked = mockClaims("creditor", { amount: "600.00", utr: "432112345678", by: "them" });
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    expect(await screen.findByText(/adarsh says they paid you ₹600.00/i)).toBeInTheDocument();
    expect(screen.getByText(/432112345678/)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /adarsh · 💸 says paid/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /confirm, i got it/i }));
    await waitFor(() => expect(asked).toEqual(["confirm f-a"]));
  });

  it("Raman can confirm a claim while looking at a month with no splits", async () => {
    const asked = mockClaims("creditor", { amount: "600.00", utr: null, by: "them" });
    server.use(
      http.get(`${API}/v1/friends/:id/statement`, () =>
        HttpResponse.json({
          ...owedStatement(ADARSH, { amount: "600.00", utr: null, by: "them" }, "they_owe"),
          items: [],
          total_share: "0.00",
          net: "0.00",
        }),
      ),
    );
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    expect(await screen.findByText(/nothing to share/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /confirm, i got it/i }));
    await waitFor(() => expect(asked).toEqual(["confirm f-a"]));
  });

  it("Raman can say the money never arrived", async () => {
    const asked = mockClaims("creditor", { amount: "600.00", utr: null, by: "them" });
    const { user } = renderWithProviders(<SplitShare today={TODAY} />);
    await user.click(await screen.findByRole("button", { name: /not received/i }));
    await waitFor(() => expect(asked).toEqual(["reject f-a"]));
  });
});
