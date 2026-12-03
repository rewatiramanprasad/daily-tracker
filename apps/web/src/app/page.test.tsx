import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("Landing page", () => {
  it("explains the product", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/daily tracker/i);
    expect(screen.getByRole("heading", { level: 2, name: /everything for your day/i })).toBeInTheDocument();
  });

  it("shows the app logo", () => {
    render(<Home />);
    expect(screen.getByRole("img", { name: "Daily Tracker" })).toBeInTheDocument();
  });

  it("shows every feature, not just protein and expenses", () => {
    render(<Home />);
    for (const name of [
      /protein planner/i,
      /expense tracker/i,
      /water & habits/i,
      /split with friends/i,
      /calendar/i,
      /today's colour/i,
    ]) {
      expect(screen.getByRole("heading", { level: 3, name })).toBeInTheDocument();
    }
  });

  it("shows the app logo", () => {
    render(<Home />);
    expect(screen.getByRole("img", { name: "Daily Tracker" })).toBeInTheDocument();
  });

  it("links to login", () => {
    render(<Home />);
    expect(screen.getByRole("link", { name: /get started/i })).toHaveAttribute("href", "/login");
  });
});
