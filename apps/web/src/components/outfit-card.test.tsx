import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { profile } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { OutfitCard } from "./outfit-card";

const TODAY = "2026-11-30";
const WHITE = { name: "White", hex: "#F8FAFC" };
const SILVER = { name: "Silver", hex: "#C0C0C0" };

function outfit(overrides: Partial<Schemas["OutfitOut"]> = {}): Schemas["OutfitOut"] {
  return {
    date: TODAY,
    sign: null,
    weekday: "Monday",
    planet: "Moon",
    wear: WHITE,
    accent: null,
    day_colours: [WHITE, SILVER],
    sign_colours: [],
    planet_day: false,
    ...overrides,
  };
}

function mockApi(o = outfit()) {
  const patched: unknown[] = [];
  server.use(
    http.get(`${API}/v1/outfit`, () => HttpResponse.json(o)),
    http.patch(`${API}/v1/me`, async ({ request }) => {
      patched.push(await request.json());
      return HttpResponse.json(profile({ zodiac_sign: "leo" }));
    }),
  );
  return patched;
}

describe("OutfitCard", () => {
  it("names today's colour and why, never by colour alone", async () => {
    mockApi();
    renderWithProviders(<OutfitCard today={TODAY} />);
    const card = await screen.findByRole("region", { name: /today's colour/i });
    expect(await within(card).findByText("Wear White")).toBeInTheDocument();
    expect(within(card).getByText(/monday · moon's day/i)).toBeInTheDocument();
    expect(within(card).getByText(/just for fun/i)).toBeInTheDocument();
  });

  it("asks for your sign to personalise, and saves it", async () => {
    const patched = mockApi();
    const { user } = renderWithProviders(<OutfitCard today={TODAY} />);
    const select = await screen.findByLabelText(/your zodiac sign/i);
    await user.selectOptions(select, "leo");
    await waitFor(() => expect(patched).toEqual([{ zodiac_sign: "leo" }]));
  });

  it("adds your sign's accent colour and marks your planet's day", async () => {
    mockApi(
      outfit({
        sign: "cancer",
        accent: SILVER,
        sign_colours: [WHITE, SILVER],
        planet_day: true,
      }),
    );
    renderWithProviders(<OutfitCard today={TODAY} />);
    const card = await screen.findByRole("region", { name: /today's colour/i });
    expect(await within(card).findByText(/with a touch of silver/i)).toBeInTheDocument();
    expect(within(card).getByText(/your planet's day/i)).toBeInTheDocument();
    expect(within(card).getByText(/cancer/i)).toBeInTheDocument();
    expect(within(card).queryByLabelText(/your zodiac sign/i)).not.toBeInTheDocument();
  });
});
