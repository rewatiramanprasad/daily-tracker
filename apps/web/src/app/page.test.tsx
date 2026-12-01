import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("Landing page", () => {
  it("explains the product", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/daily tracker/i);
    expect(screen.getByRole("heading", { name: /protein planner/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /expense tracker/i })).toBeInTheDocument();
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
