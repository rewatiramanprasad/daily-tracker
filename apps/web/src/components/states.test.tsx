import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmptyState, Skeleton } from "./states";

describe("Skeleton", () => {
  it("is announced once as loading, with the shapes hidden", () => {
    const { container } = render(<Skeleton rows={3} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    expect(container.querySelectorAll("[data-skeleton-row]")).toHaveLength(3);
    expect(container.querySelector("[data-skeleton-row]")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("EmptyState", () => {
  it("shows a picture, a title, a hint and one action", () => {
    render(
      <EmptyState emoji="🧾" title="No expenses yet" action={{ label: "Add your first", href: "/expenses" }}>
        Log what you spend and see it here.
      </EmptyState>,
    );
    expect(screen.getByRole("heading", { name: "No expenses yet" })).toBeInTheDocument();
    expect(screen.getByText("Log what you spend and see it here.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add your first" })).toHaveAttribute("href", "/expenses");
    expect(screen.getByText("🧾")).toHaveAttribute("aria-hidden", "true");
  });

  it("can run an action instead of linking", () => {
    let clicked = false;
    render(<EmptyState emoji="💧" title="No habits" action={{ label: "Start", onClick: () => (clicked = true) }} />);
    screen.getByRole("button", { name: "Start" }).click();
    expect(clicked).toBe(true);
  });
});
