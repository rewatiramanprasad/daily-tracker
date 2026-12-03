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

  it("uses a white tile with green marks on coloured backgrounds", () => {
    const { container } = render(<Logo tone="light" />);
    expect(container.querySelector("rect")).toHaveAttribute("fill", "#ffffff");
    expect(container.querySelector("path")).toHaveAttribute("stroke", "#047857");
  });

  it("drops the faint ring track and thickens strokes when tiny", () => {
    const small = render(<Logo size={16} />).container;
    expect(small.querySelectorAll("circle")).toHaveLength(1);
    expect(Number(small.querySelector("path")!.getAttribute("stroke-width"))).toBeGreaterThan(6);
    const big = render(<Logo size={48} />).container;
    expect(big.querySelectorAll("circle")).toHaveLength(2);
  });
});
