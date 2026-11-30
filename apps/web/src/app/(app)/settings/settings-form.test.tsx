import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { profile } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { SettingsForm } from "./settings-form";

describe("SettingsForm", () => {
  it("shows the saved profile", async () => {
    server.use(
      http.get(`${API}/v1/me`, () =>
        HttpResponse.json(profile({ display_name: "Raman", weight_kg: "70.0", diet_type: "eggetarian" })),
      ),
    );
    renderWithProviders(<SettingsForm />);
    expect(await screen.findByLabelText(/name/i)).toHaveValue("Raman");
    expect(screen.getByLabelText(/weight/i)).toHaveValue(70);
    expect(screen.getByLabelText(/protein goal/i)).toHaveValue("standard");
    expect(screen.getByLabelText(/diet/i)).toHaveValue("eggetarian");
  });

  it("saves changes and confirms", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/v1/me`, () => HttpResponse.json(profile())),
      http.patch(`${API}/v1/me`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(profile({ weight_kg: "72.5", protein_goal: "active" }));
      }),
    );
    const { user } = renderWithProviders(<SettingsForm />);
    await user.type(await screen.findByLabelText(/weight/i), "72.5");
    await user.selectOptions(screen.getByLabelText(/protein goal/i), "active");
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
    expect(body).toEqual({
      display_name: null,
      weight_kg: 72.5,
      protein_goal: "active",
      diet_type: "veg",
      zodiac_sign: null,
    });
  });

  it("shows the API's error when saving fails", async () => {
    server.use(
      http.get(`${API}/v1/me`, () => HttpResponse.json(profile())),
      http.patch(`${API}/v1/me`, () =>
        HttpResponse.json(
          { detail: [{ loc: ["body", "weight_kg"], msg: "Input should be greater than 20" }] },
          { status: 422 },
        ),
      ),
    );
    const { user } = renderWithProviders(<SettingsForm />);
    await user.type(await screen.findByLabelText(/weight/i), "25");
    await user.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "weight_kg: Input should be greater than 20",
    );
  });

  it("restricts weight to a sensible range", async () => {
    server.use(http.get(`${API}/v1/me`, () => HttpResponse.json(profile())));
    renderWithProviders(<SettingsForm />);
    const weight = await screen.findByLabelText(/weight/i);
    expect(weight).toHaveAttribute("min", "21");
    expect(weight).toHaveAttribute("max", "399");
  });

  it("sets the zodiac sign used for today's colour", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/v1/me`, () => HttpResponse.json(profile({ zodiac_sign: "leo" }))),
      http.patch(`${API}/v1/me`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(profile({ zodiac_sign: "pisces" }));
      }),
    );
    const { user } = renderWithProviders(<SettingsForm />);
    const sign = await screen.findByLabelText(/zodiac sign/i);
    expect(sign).toHaveValue("leo");
    await user.selectOptions(sign, "pisces");
    await user.click(screen.getByRole("button", { name: /save/i }));
    await screen.findByRole("status");
    expect(body).toMatchObject({ zodiac_sign: "pisces" });
  });
});
