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
  recent = [] as Schemas["RecentFood"][],
  favorites = [] as Schemas["FavoriteOut"][],
} = {}) {
  const calls = { logged: [] as unknown[], favPut: [] as unknown[], favDeleted: [] as string[] };
  server.use(
    http.get(`${API}/v1/me`, () => HttpResponse.json(profile({ weight_kg: "70.0" }))),
    http.get(`${API}/v1/foods`, () => HttpResponse.json(FOODS)),
    http.get(`${API}/v1/protein/day`, () => HttpResponse.json(proteinDay())),
    http.get(`${API}/v1/foods/recent`, () => HttpResponse.json(recent)),
    http.get(`${API}/v1/favorites`, () => HttpResponse.json(favorites)),
    http.get(`${API}/v1/fridge`, () => HttpResponse.json([])),
    http.post(`${API}/v1/food-logs`, async ({ request }) => {
      calls.logged.push(await request.json());
      return HttpResponse.json({}, { status: 201 });
    }),
    http.put(`${API}/v1/favorites/:id`, async ({ params, request }) => {
      calls.favPut.push({ id: params.id, ...((await request.json()) as object) });
      return HttpResponse.json({ food: paneer, quantity_g: 100 });
    }),
    http.delete(`${API}/v1/favorites/:id`, ({ params }) => {
      calls.favDeleted.push(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return calls;
}

function at(hour: number) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 30, hour, 0));
}

afterEach(() => vi.useRealTimers());

describe("Quick add on the protein page", () => {
  it("shows favourites first, then recent foods not already favourited", async () => {
    mockApi({
      favorites: [{ food: soya, quantity_g: 25 }],
      recent: [
        { food: paneer, quantity_g: 150, times_logged: 4 },
        { food: soya, quantity_g: 50, times_logged: 2 },
        { food: dal, quantity_g: 150, times_logged: 1 },
      ],
    });
    renderWithProviders(<ProteinTracker date={DATE} />);
    const quick = await screen.findByRole("region", { name: /quick add/i });
    await waitFor(() => expect(within(quick).getAllByRole("button", { name: /^log /i })).toHaveLength(3));
    const names = within(quick)
      .getAllByRole("button", { name: /^log /i })
      .map((b) => b.getAttribute("aria-label"));
    expect(names[0]).toMatch(/^Log Soya chunks \(dry\), 25 g/);
    expect(names[1]).toMatch(/^Log Paneer, 150 g/);
    expect(names[2]).toMatch(/^Log Moong \/ toor dal \(cooked\), 150 g/);
  });

  it("logs a food in one tap with its usual amount, for the meal that fits the time", async () => {
    at(13); // 1 pm → lunch
    const calls = mockApi({ recent: [{ food: paneer, quantity_g: 150, times_logged: 4 }] });
    const { user } = renderWithProviders(<ProteinTracker date={DATE} />);
    await user.click(await screen.findByRole("button", { name: /^log paneer, 150 g, lunch/i }));
    await waitFor(() =>
      expect(calls.logged).toEqual([
        { food_id: paneer.id, quantity_g: 150, meal: "lunch", logged_on: DATE },
      ]),
    );
  });

  it("uses the meal chosen in the form, so switching method keeps context", async () => {
    at(8); // breakfast by default
    const calls = mockApi({ recent: [{ food: dal, quantity_g: 150, times_logged: 1 }] });
    const { user } = renderWithProviders(<ProteinTracker date={DATE} />);
    const meal = await screen.findByLabelText(/meal/i);
    expect(meal).toHaveValue("breakfast");
    await user.selectOptions(meal, "dinner");
    await user.click(await screen.findByRole("button", { name: /^log moong.*dinner/i }));
    await waitFor(() => expect(calls.logged).toEqual([expect.objectContaining({ meal: "dinner" })]));
  });

  it("explains quick add before anything has been logged", async () => {
    mockApi();
    renderWithProviders(<ProteinTracker date={DATE} />);
    const quick = await screen.findByRole("region", { name: /quick add/i });
    expect(await within(quick).findByText(/foods you log will appear here/i)).toBeInTheDocument();
  });

  it("stars a logged food as a favourite with that amount", async () => {
    const calls = mockApi();
    const { user } = renderWithProviders(<ProteinTracker date={DATE} />);
    const star = await screen.findByRole("button", { name: /favourite paneer/i });
    expect(star).toHaveAttribute("aria-pressed", "false");
    await user.click(star);
    await waitFor(() => expect(calls.favPut).toEqual([{ id: "1", quantity_g: 100 }]));
  });

  it("un-stars a food that is already a favourite", async () => {
    const calls = mockApi({ favorites: [{ food: paneer, quantity_g: 100 }] });
    const { user } = renderWithProviders(<ProteinTracker date={DATE} />);
    const star = await screen.findByRole("button", { name: /favourite paneer/i });
    await waitFor(() => expect(star).toHaveAttribute("aria-pressed", "true"));
    await user.click(star);
    await waitFor(() => expect(calls.favDeleted).toEqual(["1"]));
  });
});
