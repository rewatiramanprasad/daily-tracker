import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { expense, profile, proteinDay } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { TodayDashboard } from "./today-dashboard";

const TODAY = "2026-11-30";

function mockApi(
  name: string | null = "Raman",
  {
    spent = [expense({ amount: "150.00" }), expense({ id: "e-2", amount: "40.00" })],
    weight = "70.0" as string | null,
    budgets = [] as unknown[],
    habits = [] as unknown[],
  } = {},
) {
  const seen: Record<string, string> = {};
  server.use(
    http.get(`${API}/v1/me`, () =>
      HttpResponse.json(profile({ display_name: name, weight_kg: weight })),
    ),
    http.get(`${API}/v1/protein/day`, () => HttpResponse.json(proteinDay())),
    http.get(`${API}/v1/outfit`, () =>
      HttpResponse.json({
        date: TODAY, sign: null, weekday: "Monday", planet: "Moon",
        wear: { name: "White", hex: "#F8FAFC" }, accent: null,
        day_colours: [], sign_colours: [], planet_day: false,
      }),
    ),
    http.get(`${API}/v1/habits`, ({ request }) => {
      seen.habits = new URL(request.url).searchParams.get("date")!;
      return HttpResponse.json(habits);
    }),
    http.put(`${API}/v1/habits/:id/days/:day`, async ({ params, request }) => {
      seen.count = `${params.id} ${params.day} ${((await request.json()) as { count: number }).count}`;
      return HttpResponse.json(habits[0] as object);
    }),
    http.get(`${API}/v1/expenses`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      seen.expenses = `${q.get("from")}..${q.get("to")}`;
      return HttpResponse.json(spent);
    }),
    http.get(`${API}/v1/budgets/status`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      seen.budgets = `${q.get("year")}-${q.get("month")}`;
      return HttpResponse.json(budgets);
    }),
    http.get(`${API}/v1/expenses/summary/monthly`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      seen.month = `${q.get("year")}-${q.get("month")}`;
      return HttpResponse.json({ year: 2026, month: 11, total: "12345.00", by_category: [] });
    }),
  );
  return seen;
}

describe("TodayDashboard", () => {
  it("greets the user by name", async () => {
    mockApi();
    renderWithProviders(<TodayDashboard today={TODAY} />);
    expect(await screen.findByRole("heading", { name: /hi, raman/i })).toBeInTheDocument();
  });

  it("falls back to a plain greeting without a name", async () => {
    mockApi(null);
    renderWithProviders(<TodayDashboard today={TODAY} />);
    expect(await screen.findByRole("heading", { name: /^hi!?$/i })).toBeInTheDocument();
  });

  it("shows today's protein progress", async () => {
    mockApi();
    renderWithProviders(<TodayDashboard today={TODAY} />);
    expect(await screen.findByText("18 g of 70 g")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Log food" })).toHaveAttribute("href", "/protein");
  });

  it("shows money spent today and this month", async () => {
    const seen = mockApi();
    renderWithProviders(<TodayDashboard today={TODAY} />);
    expect(await screen.findByText("₹190.00")).toBeInTheDocument();
    expect(await screen.findByText("₹12,345.00")).toBeInTheDocument();
    expect(seen.expenses).toBe(`${TODAY}..${TODAY}`);
    expect(seen.month).toBe("2026-11");
    expect(screen.getByRole("link", { name: /add expense/i })).toHaveAttribute("href", "/expenses");
  });

  it("says nothing was spent instead of showing ₹0.00", async () => {
    mockApi("Raman", { spent: [] });
    renderWithProviders(<TodayDashboard today={TODAY} />);
    expect(await screen.findByText(/nothing spent yet/i)).toBeInTheDocument();
    expect(screen.queryByText("₹0.00")).not.toBeInTheDocument();
  });

  it("leads with one next action that fits the day", async () => {
    mockApi();
    renderWithProviders(<TodayDashboard today={TODAY} />);
    const next = await screen.findByRole("link", { name: /^log food.*52\sg protein to go/i });
    expect(next).toHaveAttribute("href", "/protein");
  });

  it("asks for weight first when it is missing", async () => {
    mockApi("Raman", { weight: null });
    renderWithProviders(<TodayDashboard today={TODAY} />);
    const next = await screen.findByRole("link", { name: /^set your weight/i });
    expect(next).toHaveAttribute("href", "/settings");
  });

  it("shows this month's budgets with their status", async () => {
    const seen = mockApi("Raman", {
      budgets: [
        {
          category_id: "c-food",
          name: "Food",
          limit: "1000.00",
          spent: "850.00",
          remaining: "150.00",
          percent: 85,
          status: "near",
        },
      ],
    });
    renderWithProviders(<TodayDashboard today={TODAY} />);
    const list = await screen.findByRole("list", { name: /budgets/i });
    expect(list).toHaveTextContent("Near limit");
    expect(seen.budgets).toBe("2026-11");
  });

  it("invites setting budgets when there are none", async () => {
    mockApi();
    renderWithProviders(<TodayDashboard today={TODAY} />);
    expect(await screen.findByRole("link", { name: /set monthly budgets/i })).toHaveAttribute(
      "href",
      "/settings",
    );
  });

  it("shows today's habits and logs water right there", async () => {
    const seen = mockApi("Raman", {
      habits: [
        {
          id: "h-water", name: "Water", emoji: "💧", target: 8, unit: "glasses",
          date: TODAY, count: 3, done: false, streak: 2, best_streak: 5,
        },
      ],
    });
    const { user } = renderWithProviders(<TodayDashboard today={TODAY} />);
    const card = await screen.findByRole("region", { name: /habits/i });
    expect(await within(card).findByText("3 / 8 glasses")).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: /all habits/i })).toHaveAttribute("href", "/habits");
    expect(within(card).queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
    await user.click(within(card).getByRole("button", { name: /add one water/i }));
    await waitFor(() => expect(seen.count).toBe(`h-water ${TODAY} 4`));
    expect(seen.habits).toBe(TODAY);
  });

  it("invites you to track water when there are no habits", async () => {
    mockApi();
    renderWithProviders(<TodayDashboard today={TODAY} />);
    const card = await screen.findByRole("region", { name: /habits/i });
    expect(await within(card).findByRole("link", { name: /track water/i })).toHaveAttribute(
      "href",
      "/habits",
    );
  });

  it("sums up the day at a glance: date, protein, water and habits", async () => {
    mockApi("Raman", {
      habits: [
        {
          id: "h-water", name: "Water", emoji: "💧", target: 8, unit: "glasses",
          date: TODAY, count: 3, done: false, streak: 2, best_streak: 5,
        },
        {
          id: "h-walk", name: "Walk", emoji: "🚶", target: 1, unit: null,
          date: TODAY, count: 1, done: true, streak: 4, best_streak: 4,
        },
      ],
    });
    renderWithProviders(<TodayDashboard today={TODAY} />);
    const glance = await screen.findByRole("region", { name: /hi, raman/i });
    expect(glance).toHaveTextContent("Monday, 30 November");
    const stats = within(glance).getByRole("list", { name: /today at a glance/i });
    await waitFor(() => expect(stats).toHaveTextContent(/18\s*\/\s*70 g\s*Protein/));
    expect(stats).toHaveTextContent(/3\s*\/\s*8\s*Water/);
    expect(stats).toHaveTextContent(/1\s*\/\s*2\s*Habits/);
  });

  it("offers to start tracking water in the glance when there is no water habit", async () => {
    mockApi();
    renderWithProviders(<TodayDashboard today={TODAY} />);
    const stats = await screen.findByRole("list", { name: /today at a glance/i });
    expect(await within(stats).findByRole("link", { name: /add water/i })).toHaveAttribute(
      "href",
      "/habits",
    );
  });

  it("suggests today's outfit colour", async () => {
    mockApi();
    renderWithProviders(<TodayDashboard today={TODAY} />);
    const card = await screen.findByRole("region", { name: /today's colour/i });
    expect(await within(card).findByText("Wear White")).toBeInTheDocument();
  });
});
