import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { CATEGORIES, profile } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import SettingsPage from "./page";

describe("Settings page", () => {
  it("has profile and appearance sections, with the theme switch", async () => {
    server.use(
      http.get(`${API}/v1/me`, () => HttpResponse.json(profile())),
      http.get(`${API}/v1/categories`, () => HttpResponse.json(CATEGORIES)),
      http.get(`${API}/v1/budgets`, () => HttpResponse.json([])),
    );
    renderWithProviders(<SettingsPage />);
    expect(screen.getByRole("heading", { name: /profile/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /appearance/i })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: /theme/i })).toBeInTheDocument();
    expect(await screen.findByLabelText(/weight/i)).toBeInTheDocument();
    expect(await screen.findByLabelText("Food (₹ per month)")).toBeInTheDocument();
  });
});
