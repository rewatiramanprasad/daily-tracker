import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo } from "./logo";

describe("Logo", () => {
  it("is an image named after the app", () => {
    render(<Logo />);
    expect(screen.getByRole("img", { name: "Daily Tracker" })).toBeInTheDocument();
  });

  it("hides from screen readers when the name is already written next to it", () => {
    const { container } = render(<Logo decorative />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
