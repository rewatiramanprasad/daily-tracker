import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { FOODS, profile, proteinDay } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { ProteinTracker } from "./protein-tracker";

const DATE = "2026-11-30";
const [paneer, dal, soya] = FOODS;

function mockApi({
  fridge = [] as Schemas["FoodOut"][],
  day = proteinDay(),
} = {}) {
  const calls = { logged: [] as unknown[], added: [] as string[], removed: [] as string[] };
  server.use(
    http.get(`${API}/v1/me`, () => HttpResponse.json(profile({ weight_kg: "70.0" }))),
    http.get(`${API}/v1/foods`, () => HttpResponse.json(FOODS)),
    http.get(`${API}/v1/protein/day`, () => HttpResponse.json(day)),
    http.get(`${API}/v1/foods/recent`, () => HttpResponse.json([])),
    http.get(`${API}/v1/favorites`, () => HttpResponse.json([])),
    http.get(`${API}/v1/fridge`, () => HttpResponse.json(fridge)),
    http.put(`${API}/v1/fridge/:id`, ({ params }) => {
      calls.added.push(String(params.id));
      return HttpResponse.json(FOODS.find((f) => String(f.id) === params.id));
    }),
    http.delete(`${API}/v1/fridge/:id`, ({ params }) => {
      calls.removed.push(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${API}/v1/food-logs`, async ({ request }) => {
      calls.logged.push(await request.json());
      return HttpResponse.json({}, { status: 201 });
    }),
  );
  return calls;
}

afterEach(() => vi.useRealTimers());

describe("My fridge on the protein page", () => {
  it("explains the fridge before anything is added", async () => {
    mockApi();
    renderWithProviders(<ProteinTracker date={DATE} />);
    const fridge = await screen.findByRole("region", { name: /in my fridge/i });
    expect(await within(fridge).findByText(/add what you have at home/i)).toBeInTheDocument();
  });

  it("adds a food to the fridge", async () => {
    const calls = mockApi();
    const { user } = renderWithProviders(<ProteinTracker date={DATE} />);
    const fridge = await screen.findByRole("region", { name: /in my fridge/i });
    const picker = await within(fridge).findByLabelText(/add to fridge/i);
    await waitFor(() => expect(within(picker).getAllByRole("option")).toHaveLength(3));
    await user.selectOptions(picker, String(soya.id));
    await user.click(within(fridge).getByRole("button", { name: /^add$/i }));
    await waitFor(() => expect(calls.added).toEqual([String(soya.id)]));
  });

  it("only offers foods that are not in the fridge yet", async () => {
    mockApi({ fridge: [paneer] });
    renderWithProviders(<ProteinTracker date={DATE} />);
    const fridge = await screen.findByRole("region", { name: /in my fridge/i });
    const picker = await within(fridge).findByLabelText(/add to fridge/i);
    await waitFor(() =>
      expect(within(picker).getAllByRole("option").map((o) => o.textContent)).toEqual([
        "Moong / toor dal (cooked)",
        "Soya chunks (dry)",
      ]),
    );
  });

  it("logs one serving of a fridge food in one tap", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 30, 20, 0)); // 8 pm → dinner
    const calls = mockApi({ fridge: [dal] });
    const { user } = renderWithProviders(<ProteinTracker date={DATE} />);
    const fridge = await screen.findByRole("region", { name: /in my fridge/i });
    await user.click(await within(fridge).findByRole("button", { name: /^log moong.*150 g, dinner/i }));
    await waitFor(() =>
      expect(calls.logged).toEqual([
        { food_id: dal.id, quantity_g: 150, meal: "dinner", logged_on: DATE },
      ]),
    );
  });

  it("removes a food once it's finished", async () => {
    const calls = mockApi({ fridge: [paneer] });
    const { user } = renderWithProviders(<ProteinTracker date={DATE} />);
    await user.click(await screen.findByRole("button", { name: /remove paneer from fridge/i }));
    await waitFor(() => expect(calls.removed).toEqual([String(paneer.id)]));
  });

  it("lists fridge foods first in the food picker and selects one", async () => {
    mockApi({ fridge: [soya] });
    renderWithProviders(<ProteinTracker date={DATE} />);
    const picker = await screen.findByLabelText(/^food$/i);
    await waitFor(() => expect(picker).toHaveValue(String(soya.id)));
    const groups = within(picker).getAllByRole("group");
    expect(groups.map((g) => g.getAttribute("label"))).toEqual(["In my fridge", "All foods"]);
    expect(within(groups[0]).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Soya chunks (dry) (1/2 cup dry)",
    ]);
  });

  it("marks suggestions that are already in the fridge", async () => {
    mockApi({
      fridge: [soya],
      day: proteinDay({
        suggestions: [
          { food: soya, servings: 1, protein_g: "26.0", in_fridge: true },
          { food: paneer, servings: 1, protein_g: "18.0", in_fridge: false },
        ],
      }),
    });
    renderWithProviders(<ProteinTracker date={DATE} />);
    const list = await screen.findByRole("list", { name: /suggestions/i });
    const [first, second] = within(list).getAllByRole("listitem");
    expect(within(first).getByText(/in fridge/i)).toBeInTheDocument();
    expect(within(second).queryByText(/in fridge/i)).not.toBeInTheDocument();
  });
});
