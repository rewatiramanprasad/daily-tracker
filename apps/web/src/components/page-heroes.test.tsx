import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { expense, profile, proteinDay } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import {
  CalendarHero,
  ExpensesHero,
  HabitsHero,
  ProteinHero,
  ReportsHero,
  SettingsHero,
  SplitHero,
} from "./page-heroes";

const TODAY = "2026-11-30";

const habit = (over: object) => ({
  id: "h", name: "Walk", emoji: "🚶", target: 1, unit: null, date: TODAY,
  count: 0, done: false, streak: 0, best_streak: 0, ...over,
});

async function stats(title: RegExp) {
  const hero = await screen.findByRole("region", { name: title });
  expect(within(hero).getByRole("heading", { level: 1 })).toBeInTheDocument();
  return within(hero).getByRole("list", { name: /at a glance/i });
}

describe("page heroes", () => {
  it("Protein: eaten of target, grams left and foods logged", async () => {
    server.use(http.get(`${API}/v1/protein/day`, () => HttpResponse.json(proteinDay())));
    renderWithProviders(<ProteinHero today={TODAY} />);
    const list = await stats(/^protein$/i);
    expect(await within(list).findByText(/18\s\/\s70\sg/)).toBeInTheDocument();
    expect(list).toHaveTextContent(/52\sg\s*Left/);
    expect(list).toHaveTextContent(/1\s*Food logged/);
  });

  it("Expenses: today, this month and the top category", async () => {
    server.use(
      http.get(`${API}/v1/expenses`, () =>
        HttpResponse.json([expense({ amount: "150.00" }), expense({ id: "e2", amount: "40.00" })]),
      ),
      http.get(`${API}/v1/expenses/summary/monthly`, () =>
        HttpResponse.json({
          year: 2026, month: 11, total: "6820.00",
          by_category: [{ category_id: "c", name: "Rent", total: "4500.00", subcategories: [] }],
        }),
      ),
    );
    renderWithProviders(<ExpensesHero today={TODAY} />);
    const list = await stats(/^expenses$/i);
    expect(await within(list).findByText("₹190")).toBeInTheDocument();
    expect(await within(list).findByText("₹6,820")).toBeInTheDocument();
    expect(list).toHaveTextContent("Rent");
    expect(screen.getByRole("link", { name: /import from gpay/i })).toHaveAttribute(
      "href",
      "/expenses/import",
    );
  });

  it("Habits: water, habits done and the best current streak", async () => {
    server.use(
      http.get(`${API}/v1/habits`, () =>
        HttpResponse.json([
          habit({ id: "w", name: "Water", emoji: "💧", target: 8, unit: "glasses", count: 5, streak: 4 }),
          habit({ id: "k", count: 1, done: true, streak: 12 }),
        ]),
      ),
    );
    renderWithProviders(<HabitsHero today={TODAY} />);
    const list = await stats(/water & habits/i);
    expect(await within(list).findByText("5 / 8")).toBeInTheDocument();
    expect(list).toHaveTextContent(/1 \/ 2\s*Done today/);
    expect(list).toHaveTextContent(/12 days\s*Best streak/);
  });

  it("Split: what friends owe you in total", async () => {
    server.use(
      http.get(`${API}/v1/friends`, () =>
        HttpResponse.json([
          { id: "a", name: "Amit", owes: "190.00" },
          { id: "b", name: "Priya", owes: "60.00" },
          { id: "c", name: "Rahul", owes: "0.00" },
        ]),
      ),
    );
    renderWithProviders(<SplitHero />);
    const list = await stats(/split & share/i);
    expect(await within(list).findByText("₹250")).toBeInTheDocument();
    expect(list).toHaveTextContent(/2 of 3\s*Friends who owe/);
    expect(list).not.toHaveTextContent(/you owe/i);
  });

  it("Split: also shows what you owe friends who joined, net per friend", async () => {
    server.use(
      http.get(`${API}/v1/friends`, () =>
        HttpResponse.json([
          { id: "a", name: "Amit", owes: "190.00", i_owe: "0.00", linked: false },
          { id: "b", name: "Adarsh", owes: "600.00", i_owe: "200.00", linked: true },
          { id: "c", name: "Raman", owes: "0.00", i_owe: "300.00", linked: true },
        ]),
      ),
    );
    renderWithProviders(<SplitHero />);
    const list = await stats(/split & share/i);
    expect(await within(list).findByText("₹590")).toBeInTheDocument(); // 190 + (600 − 200)
    expect(list).toHaveTextContent(/2 of 3\s*Friends who owe/);
    expect(within(list).getByText("₹300")).toBeInTheDocument();
    expect(list).toHaveTextContent(/You owe/);
  });

  it("Reports: this month and this year", async () => {
    server.use(
      http.get(`${API}/v1/expenses/summary/monthly`, () =>
        HttpResponse.json({ year: 2026, month: 11, total: "6820.00", by_category: [] }),
      ),
      http.get(`${API}/v1/expenses/summary/yearly`, () =>
        HttpResponse.json({ year: 2026, total: "98450.00", by_category: [], by_month: [] }),
      ),
    );
    renderWithProviders(<ReportsHero today={TODAY} />);
    const list = await stats(/^reports$/i);
    expect(await within(list).findByText("₹6,820")).toBeInTheDocument();
    expect(await within(list).findByText("₹98,450")).toBeInTheDocument();
  });

  it("Calendar: days logged and protein goals met this month", async () => {
    server.use(
      http.get(`${API}/v1/calendar`, () =>
        HttpResponse.json({
          year: 2026, month: 11, protein_target_g: 70,
          days: [
            { date: "2026-11-01", protein_g: "72.0", protein_logs: 2, spent: null, expense_count: 0 },
            { date: "2026-11-02", protein_g: "30.0", protein_logs: 1, spent: "50.00", expense_count: 1 },
            { date: "2026-11-03", protein_g: null, protein_logs: 0, spent: null, expense_count: 0 },
          ],
        }),
      ),
    );
    renderWithProviders(<CalendarHero today={TODAY} />);
    const list = await stats(/^calendar$/i);
    expect(await within(list).findByText("2")).toBeInTheDocument();
    expect(list).toHaveTextContent(/2\s*Days logged/);
    expect(list).toHaveTextContent(/1\s*Goals met/);
  });

  it("Settings: who you are and your setup", async () => {
    server.use(
      http.get(`${API}/v1/me`, () =>
        HttpResponse.json(profile({ display_name: "Raman", weight_kg: "70.0", zodiac_sign: "leo" })),
      ),
    );
    renderWithProviders(<SettingsHero />);
    const list = await stats(/^settings$/i);
    expect(await within(list).findByText("70 kg")).toBeInTheDocument();
    expect(list).toHaveTextContent("Vegetarian");
    expect(list).toHaveTextContent("♌ Leo");
    expect(screen.getByText("raman@test.dev")).toBeInTheDocument();
  });
});
