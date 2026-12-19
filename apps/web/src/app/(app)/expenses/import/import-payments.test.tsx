import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { CATEGORIES } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { router } from "@/test/router";
import { API, server } from "@/test/server";
import { ImportPayments } from "./import-payments";

// pdf.js needs a real browser; the statement's text lines are what matter here.
const pdfText = vi.hoisted(() => ({ lines: [] as string[] }));
vi.mock("@/lib/pdf-lines", () => ({ pdfLines: async () => pdfText.lines }));

const CSV = [
  "Date,Payee,Amount,Type",
  "2026-12-14,Swiggy,420,Debit",
  "2026-12-13,Sharma Kirana,640,Debit",
  "2026-12-12,Rapido,85,Debit",
  "2026-12-11,Swiggy,300,Debit",
  "2026-12-10,Raman,500,Credit",
].join("\n");

type Suggestion = {
  category_id: string | null;
  note: string | null;
  source: string | null;
  imported?: boolean;
  duplicate?: { expense_id: string; category: string; note: string | null; payee: string | null } | null;
};

function mockApi(byPayee: Record<string, Suggestion> = {}) {
  const calls = {
    imported: [] as unknown[],
    received: [] as unknown[],
    settled: [] as string[],
    suggested: [] as unknown[],
  };
  server.use(
    http.get(`${API}/v1/categories`, () => HttpResponse.json(CATEGORIES)),
    http.get(`${API}/v1/friends`, () => HttpResponse.json([])),
    http.post(`${API}/v1/imports/suggest`, async ({ request }) => {
      const { items } = (await request.json()) as { items: { ref: string; payee: string }[] };
      calls.suggested.push(...items);
      return HttpResponse.json(
        items.map(({ ref, payee }) => ({
          ref,
          imported: false,
          ...(byPayee[payee] ?? { category_id: null, note: null, source: null }),
        })),
      );
    }),
    http.post(`${API}/v1/imports/received`, async ({ request }) => {
      const { items } = (await request.json()) as { items: { ref: string; payer: string; amount: string; date: string }[] };
      calls.received.push(...items);
      return HttpResponse.json(
        items
          .filter((i) => i.payer === "Raman")
          .map((i) => ({
            ref: i.ref,
            friend_id: "f-raman",
            friend_name: "Raman",
            amount: i.amount,
            kind: "owed",
            up_to: i.date,
          })),
      );
    }),
    http.post(`${API}/v1/friends/:id/settle`, ({ params, request }) => {
      const q = new URL(request.url).searchParams;
      calls.settled.push(`${params.id} ${q.get("from")}..${q.get("to")}`);
      return HttpResponse.json({});
    }),
    http.post(`${API}/v1/friends/:id/claim/confirm`, ({ params }) => {
      calls.settled.push(`confirm ${params.id}`);
      return HttpResponse.json({});
    }),
    http.post(`${API}/v1/imports`, async ({ request }) => {
      const body = (await request.json()) as { items: unknown[] };
      calls.imported.push(...body.items);
      return HttpResponse.json({ created: body.items.length, skipped: 0 }, { status: 201 });
    }),
  );
  return calls;
}

async function upload(user: ReturnType<typeof renderWithProviders>["user"], text = CSV, name = "gpay.csv") {
  await user.upload(screen.getByLabelText(/choose your export file/i), new File([text], name, { type: "text/csv" }));
}

const row = (name: RegExp) => screen.getByRole("listitem", { name });

describe("ImportPayments", () => {
  it("lists the payments with remembered and guessed categories", async () => {
    mockApi({
      Swiggy: { category_id: "c-dinner", note: null, source: "guess" },
      "Sharma Kirana": { category_id: "c-lunch", note: "atta, dal", source: "remembered" },
    });
    const { user } = renderWithProviders(<ImportPayments />);
    await upload(user);

    expect(await screen.findByText(/4 payments to review/i)).toBeInTheDocument();
    expect(screen.getByText(/1 received skipped/i)).toBeInTheDocument();

    const kirana = row(/sharma kirana/i);
    expect(within(kirana).getByRole("combobox", { name: /category/i })).toHaveValue("c-lunch");
    expect(within(kirana).getByRole("textbox", { name: /note/i })).toHaveValue("atta, dal");
    expect(within(kirana).getByText(/remembered/i)).toBeInTheDocument();
    expect(within(row(/rapido/i)).getByRole("combobox", { name: /category/i })).toHaveValue("");
  });

  it("changing a payee's category updates its other payments too", async () => {
    mockApi();
    const { user } = renderWithProviders(<ImportPayments />);
    await upload(user);
    const [first, second] = await screen.findAllByRole("listitem", { name: /swiggy/i });
    await user.selectOptions(within(first).getByRole("combobox", { name: /category/i }), "c-dinner");
    expect(within(second).getByRole("combobox", { name: /category/i })).toHaveValue("c-dinner");
  });

  it("imports the ticked payments with notes and splits, then goes back to Expenses", async () => {
    const calls = mockApi({
      Swiggy: { category_id: "c-dinner", note: null, source: "guess" },
      "Sharma Kirana": { category_id: "c-lunch", note: null, source: "remembered" },
    });
    const { user } = renderWithProviders(<ImportPayments />);
    await upload(user);

    // Rapido has no category yet: untick it.
    await user.click(within(await screen.findByRole("listitem", { name: /rapido/i })).getByRole("checkbox", { name: /^add rapido/i }));

    const [swiggy] = screen.getAllByRole("listitem", { name: /swiggy/i });
    await user.type(within(swiggy).getByRole("textbox", { name: /note/i }), "Team dinner");
    await user.click(within(swiggy).getByRole("checkbox", { name: /split with friends/i }));
    await user.type(within(swiggy).getByRole("combobox", { name: /friend's name/i }), "Adarsh");
    await user.click(within(swiggy).getByRole("button", { name: /add friend/i }));

    await user.click(screen.getByRole("button", { name: /import 3 payments/i }));
    await waitFor(() => expect(calls.imported).toHaveLength(3));
    expect(calls.imported[0]).toEqual({
      ref: expect.stringMatching(/^gp-/),
      payee: "Swiggy",
      category_id: "c-dinner",
      amount: "420.00",
      spent_on: "2026-12-14",
      payment_mode: "upi",
      note: "Team dinner",
      splits: [{ friend_name: "Adarsh", amount: "210.00" }],
    });
    expect(await screen.findByText(/added 3 expenses/i)).toBeInTheDocument();
    expect(router.push).toHaveBeenCalledWith("/expenses");
  });

  it("asks for a category before importing", async () => {
    const calls = mockApi();
    const { user } = renderWithProviders(<ImportPayments />);
    await upload(user);
    await user.click(await screen.findByRole("button", { name: /import 4 payments/i }));
    expect(await screen.findByText(/pick a category for 4 payments/i)).toBeInTheDocument();
    expect(calls.imported).toEqual([]);
  });

  it("unticks payments that look like expenses you already added, and says why", async () => {
    const calls = mockApi({
      Rapido: {
        category_id: "c-metro",
        note: null,
        source: "remembered",
        duplicate: { expense_id: "e-9", category: "Travel › Metro", note: "office", payee: null },
      },
    });
    const { user } = renderWithProviders(<ImportPayments />);
    await upload(user);
    const rapido = await screen.findByRole("listitem", { name: /rapido/i });
    expect(calls.suggested).toContainEqual(
      expect.objectContaining({ payee: "Rapido", amount: "85.00", spent_on: "2026-12-12" }),
    );
    expect(within(rapido).getByText(/possible duplicate: you already have travel › metro \(office\)/i)).toBeInTheDocument();
    expect(within(rapido).getByRole("checkbox", { name: /^add rapido/i })).not.toBeChecked();
    expect(screen.getByText(/1 possible duplicate unticked/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /import 3 payments/i })).toBeInTheDocument();
    // You can still add it if it really is a second payment.
    await user.click(within(rapido).getByRole("checkbox", { name: /^add rapido/i }));
    expect(screen.getByRole("button", { name: /import 4 payments/i })).toBeInTheDocument();
  });

  it("hides payments that are already imported", async () => {
    mockApi({ Rapido: { category_id: "c-metro", note: null, source: "remembered", imported: true } });
    const { user } = renderWithProviders(<ImportPayments />);
    await upload(user);
    expect(await screen.findByText(/1 already added/i)).toBeInTheDocument();
    expect(screen.queryByRole("listitem", { name: /rapido/i })).not.toBeInTheDocument();
  });

  it("spots friends paying you back in money received, and marks them paid", async () => {
    const calls = mockApi();
    const { user } = renderWithProviders(<ImportPayments />);
    await upload(user);
    expect(await screen.findByRole("heading", { name: /friends paying you back/i })).toBeInTheDocument();
    expect(calls.received).toEqual([
      { ref: expect.stringMatching(/^gp-/), payer: "Raman", amount: "500.00", date: "2026-12-10" },
    ]);
    expect(screen.getByText(/raman paid you ₹500.00/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /mark raman's ₹500.00 as paid/i }));
    await waitFor(() => expect(calls.settled).toEqual(["f-raman 2000-01-01..2026-12-10"]));
    expect(await screen.findByText(/marked paid ✓/i)).toBeInTheDocument();
  });

  it("reads a GPay statement PDF and checks it against the statement's totals", async () => {
    mockApi();
    pdfText.lines = [
      "Transaction statement period  Sent  Received",
      "01 November 2026 - 30 November 2026  ₹505  ₹500",
      "14 Dec, 2026  Paid to Swiggy  ₹420",
      "01:05 PM  UPI Transaction ID: 111111111111",
      "12 Dec, 2026  Paid to Rapido  ₹85",
      "09:00 AM  UPI Transaction ID: 222222222222",
      "10 Dec, 2026  Received from Raman  ₹500",
      "10:00 AM  UPI Transaction ID: 333333333333",
    ];
    const { user } = renderWithProviders(<ImportPayments />);
    await user.upload(
      screen.getByLabelText(/choose your export file/i),
      new File(["%PDF-1.5"], "gpay_statement.pdf", { type: "application/pdf" }),
    );
    expect(await screen.findByText(/2 payments to review/i)).toBeInTheDocument();
    expect(screen.getByText(/matches the statement: ₹505.00 sent/i)).toBeInTheDocument();
    expect(await screen.findByText(/raman paid you ₹500.00/i)).toBeInTheDocument();
  });

  it("warns when the PDF totals don't add up", async () => {
    mockApi();
    pdfText.lines = [
      "Transaction statement period  Sent  Received",
      "01 November 2026 - 30 November 2026  ₹999  ₹0",
      "14 Dec, 2026  Paid to Swiggy  ₹420",
      "01:05 PM  UPI Transaction ID: 111111111111",
    ];
    const { user } = renderWithProviders(<ImportPayments />);
    await user.upload(
      screen.getByLabelText(/choose your export file/i),
      new File(["%PDF-1.5"], "gpay_statement.pdf", { type: "application/pdf" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/read ₹420.00 of ₹999.00 sent/i);
  });

  it("explains a file it cannot read", async () => {
    mockApi();
    const { user } = renderWithProviders(<ImportPayments />);
    await upload(user, "foo,bar\n1,2");
    expect(await screen.findByRole("alert")).toHaveTextContent(/date/i);
  });
});
