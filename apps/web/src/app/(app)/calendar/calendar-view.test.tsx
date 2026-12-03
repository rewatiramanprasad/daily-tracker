import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { calendarMonth, expense, CATEGORIES, proteinDay } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { CalendarView } from "./calendar-view";

const TODAY = "2026-11-30";

function mockApi() {
  const months: string[] = [];
  server.use(
    http.get(`${API}/v1/calendar`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      const [y, m] = [Number(q.get("year")), Number(q.get("month"))];
      months.push(`${y}-${m}`);
      return HttpResponse.json(
        calendarMonth(y, m, {
          "2026-11-10": { protein_g: "72.0", protein_logs: 3, spent: "150.50", expense_count: 2 },
          "2026-11-11": { protein_g: "30.0", protein_logs: 1 },
          "2026-11-12": { spent: "40.00", expense_count: 1 },
        }),
      );
    }),
    http.get(`${API}/v1/protein/day`, ({ request }) => {
      const date = new URL(request.url).searchParams.get("date")!;
      return HttpResponse.json(proteinDay({ date }));
    }),
    http.get(`${API}/v1/expenses`, () =>
      HttpResponse.json([expense({ amount: "150.50", note: "Thali" })]),
    ),
    http.get(`${API}/v1/categories`, () => HttpResponse.json(CATEGORIES)),
  );
  return months;
}

const cell = (name: RegExp) => screen.getByRole("button", { name });
const dataLoaded = () => screen.findByRole("button", { name: /protein goal met/ });

describe("CalendarView: month", () => {
  it("shows the current month in a Monday-first grid", async () => {
    const months = mockApi();
    renderWithProviders(<CalendarView today={TODAY} />);
    expect(screen.getByRole("heading", { name: "November 2026" })).toBeInTheDocument();
    const grid = await screen.findByRole("grid", { name: /november 2026/i });
    const headers = within(grid).getAllByRole("columnheader");
    expect(headers.map((h) => h.textContent)).toEqual([
      "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun",
    ]);
    expect(within(grid).getAllByRole("button")).toHaveLength(30);
    expect(months).toContain("2026-11");
  });

  it("describes each day in words, not colour alone", async () => {
    mockApi();
    renderWithProviders(<CalendarView today={TODAY} />);
    await dataLoaded();
    expect(cell(/^10 November/)).toHaveAccessibleName(
      "10 November: protein goal met, 72\u00a0g; spent ₹150.50",
    );
    expect(cell(/^11 November/)).toHaveAccessibleName("11 November: 30\u00a0g of 70\u00a0g protein");
    expect(cell(/^12 November/)).toHaveAccessibleName("12 November: protein not logged; spent ₹40.00");
    expect(cell(/^15 November/)).toHaveAccessibleName("15 November: protein not logged");
  });

  it("marks each day's status for the heatmap", async () => {
    mockApi();
    renderWithProviders(<CalendarView today={TODAY} />);
    await dataLoaded();
    expect(cell(/^10 November/)).toHaveAttribute("data-status", "met");
    expect(cell(/^11 November/)).toHaveAttribute("data-status", "partial");
    expect(cell(/^15 November/)).toHaveAttribute("data-status", "not-logged");
    expect(cell(/^30 November/)).toHaveAttribute("aria-current", "date");
  });

  it("summarises the month", async () => {
    mockApi();
    renderWithProviders(<CalendarView today={TODAY} />);
    const summary = await screen.findByRole("region", { name: /month summary/i });
    expect(within(summary).getByText("1 of 2")).toBeInTheDocument(); // goal met / days logged
    expect(within(summary).getByText("₹190.50")).toBeInTheDocument();
  });

  it("moves between months with buttons and swipes, never into the future", async () => {
    const months = mockApi();
    const { user } = renderWithProviders(<CalendarView today={TODAY} />);
    await screen.findByRole("grid");
    expect(screen.getByRole("button", { name: /next month/i })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: /previous month/i }));
    expect(screen.getByRole("heading", { name: "October 2026" })).toBeInTheDocument();

    const area = screen.getByTestId("calendar-swipe");
    fireEvent.touchStart(area, { touches: [{ clientX: 100, clientY: 0 }] });
    fireEvent.touchEnd(area, { changedTouches: [{ clientX: 300, clientY: 0 }] }); // swipe right = back
    expect(screen.getByRole("heading", { name: "September 2026" })).toBeInTheDocument();

    fireEvent.touchStart(area, { touches: [{ clientX: 300, clientY: 0 }] });
    fireEvent.touchEnd(area, { changedTouches: [{ clientX: 100, clientY: 0 }] }); // swipe left = forward
    expect(screen.getByRole("heading", { name: "October 2026" })).toBeInTheDocument();
    await waitFor(() => expect(months).toEqual(expect.arrayContaining(["2026-10", "2026-9"])));
  });

  it("does not let you open future days", async () => {
    mockApi();
    renderWithProviders(<CalendarView today="2026-11-20" />);
    await screen.findByRole("grid");
    expect(cell(/^21 November/)).toBeDisabled();
    expect(cell(/^20 November/)).toBeEnabled();
  });
});

describe("CalendarView: day", () => {
  it("opens a day from the month grid", async () => {
    mockApi();
    const { user } = renderWithProviders(<CalendarView today={TODAY} />);
    await screen.findByRole("grid");
    await user.click(cell(/^10 November/));
    expect(screen.getByRole("tab", { name: "Day" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Tuesday, 10 November 2026" })).toBeInTheDocument();
    expect(await screen.findByText("18 g of 70 g")).toBeInTheDocument();
    expect(await screen.findByText("Thali", { exact: false })).toBeInTheDocument();
  });

  it("switches views with the tabs", async () => {
    mockApi();
    const { user } = renderWithProviders(<CalendarView today={TODAY} />);
    await user.click(screen.getByRole("tab", { name: "Day" }));
    expect(screen.getByRole("heading", { name: "Monday, 30 November 2026" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Month" }));
    expect(screen.getByRole("heading", { name: "November 2026" })).toBeInTheDocument();
  });

  it("moves between days, and the month view follows", async () => {
    mockApi();
    const { user } = renderWithProviders(<CalendarView today={TODAY} />);
    await user.click(screen.getByRole("tab", { name: "Day" }));
    expect(screen.getByRole("button", { name: /next day/i })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: /previous day/i }));
    expect(screen.getByRole("heading", { name: "Sunday, 29 November 2026" })).toBeInTheDocument();

    for (let i = 0; i < 29; i++) {
      await user.click(screen.getByRole("button", { name: /previous day/i }));
    }
    expect(screen.getByRole("heading", { name: "Saturday, 31 October 2026" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Month" }));
    expect(screen.getByRole("heading", { name: "October 2026" })).toBeInTheDocument();
  });

  it("links to log food and add expenses", async () => {
    mockApi();
    const { user } = renderWithProviders(<CalendarView today={TODAY} />);
    await user.click(screen.getByRole("tab", { name: "Day" }));
    expect(screen.getByRole("link", { name: /log food/i })).toHaveAttribute("href", "/protein");
    expect(screen.getByRole("link", { name: /add expense/i })).toHaveAttribute("href", "/expenses");
  });
});
