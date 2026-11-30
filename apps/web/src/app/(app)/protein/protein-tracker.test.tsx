import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { FOODS, profile, proteinDay } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { ProteinTracker } from "./protein-tracker";

const DATE = "2026-11-30";

function mockApi(day = proteinDay()) {
  const calls: { foodsDiet?: string | null; dayDate?: string | null } = {};
  server.use(
    http.get(`${API}/v1/me`, () => HttpResponse.json(profile({ weight_kg: "70.0" }))),
    http.get(`${API}/v1/foods`, ({ request }) => {
      calls.foodsDiet = new URL(request.url).searchParams.get("diet");
      return HttpResponse.json(FOODS);
    }),
    http.get(`${API}/v1/protein/day`, ({ request }) => {
      calls.dayDate = new URL(request.url).searchParams.get("date");
      return HttpResponse.json(day);
    }),
    http.get(`${API}/v1/foods/recent`, () => HttpResponse.json([])),
    http.get(`${API}/v1/favorites`, () => HttpResponse.json([])),
    http.get(`${API}/v1/fridge`, () => HttpResponse.json([])),
  );
  return calls;
}

describe("ProteinTracker", () => {
  it("shows target, eaten and remaining for the day", async () => {
    const calls = mockApi();
    renderWithProviders(<ProteinTracker date={DATE} />);
    const progress = await screen.findByRole("progressbar", { name: /protein/i });
    expect(progress).toHaveAttribute("aria-valuenow", "18");
    expect(progress).toHaveAttribute("aria-valuemax", "70");
    expect(screen.getByText("18 g of 70 g")).toBeInTheDocument();
    expect(screen.getByText(/52 g to go/i)).toBeInTheDocument();
    expect(calls.dayDate).toBe(DATE);
  });

  it("asks for weight when there is no target yet", async () => {
    mockApi(proteinDay({ target_g: null, remaining_g: null, suggestions: [] }));
    renderWithProviders(<ProteinTracker date={DATE} />);
    const link = await screen.findByRole("link", { name: /set your weight/i });
    expect(link).toHaveAttribute("href", "/settings");
  });

  it("celebrates when the goal is reached", async () => {
    mockApi(proteinDay({ consumed_g: "75.0", remaining_g: "0", suggestions: [] }));
    renderWithProviders(<ProteinTracker date={DATE} />);
    expect(await screen.findByText(/goal reached/i)).toBeInTheDocument();
  });

  it("suggests foods for the rest of the day", async () => {
    mockApi();
    renderWithProviders(<ProteinTracker date={DATE} />);
    const list = await screen.findByRole("list", { name: /suggestions/i });
    expect(within(list).getByText(/soya chunks/i)).toBeInTheDocument();
    expect(within(list).getByText(/2 × 1\/2 cup dry/)).toBeInTheDocument();
    expect(within(list).getByText("52 g")).toBeInTheDocument();
  });

  it("lists what was eaten", async () => {
    mockApi();
    renderWithProviders(<ProteinTracker date={DATE} />);
    const list = await screen.findByRole("list", { name: /eaten today/i });
    expect(within(list).getByText("Paneer")).toBeInTheDocument();
    expect(within(list).getByText(/lunch · 100 g/i)).toBeInTheDocument();
  });

  it("only offers foods that fit the user's diet", async () => {
    const calls = mockApi();
    renderWithProviders(<ProteinTracker date={DATE} />);
    await screen.findByRole("option", { name: /^paneer \(/i }); // the log form, not the fridge picker
    expect(calls.foodsDiet).toBe("veg");
  });

  it("logs servings of a food as grams", async () => {
    mockApi();
    let posted: unknown;
    server.use(
      http.post(`${API}/v1/food-logs`, async ({ request }) => {
        posted = await request.json();
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    const { user } = renderWithProviders(<ProteinTracker date={DATE} />);
    await screen.findByRole("option", { name: /^moong.*\(1 katori\)/i });
    await user.selectOptions(screen.getByLabelText(/^food$/i), "2");
    await user.clear(screen.getByLabelText(/servings/i));
    await user.type(screen.getByLabelText(/servings/i), "2");
    await user.selectOptions(screen.getByLabelText(/meal/i), "dinner");
    const form = screen.getByLabelText(/^food$/i).closest("form")!;
    await user.click(within(form).getByRole("button", { name: /add/i }));
    await waitFor(() =>
      expect(posted).toEqual({ food_id: 2, quantity_g: 300, meal: "dinner", logged_on: DATE }),
    );
  });

  it("deletes an entry", async () => {
    mockApi();
    let deleted = "";
    server.use(
      http.delete(`${API}/v1/food-logs/:id`, ({ params }) => {
        deleted = String(params.id);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = renderWithProviders(<ProteinTracker date={DATE} />);
    await user.click(await screen.findByRole("button", { name: /remove paneer/i }));
    await waitFor(() => expect(deleted).toBe("log-1"));
  });
});
