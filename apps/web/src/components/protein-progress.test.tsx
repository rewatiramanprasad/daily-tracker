import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { proteinDay } from "@/test/fixtures";
import { ProteinProgress } from "./protein-progress";

describe("ProteinProgress", () => {
  it("shows the maths as labelled numbers: target − eaten = left", () => {
    render(<ProteinProgress day={proteinDay()} />);
    const maths = screen.getByRole("list", { name: /protein maths/i });
    const rows = within(maths).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent?.replace(/\u00a0/g, " "))).toEqual(["Target70 g", "−Eaten18 g", "=Left52 g"]);
  });

  it("shows 0 g left and a ✓ once the goal is reached", () => {
    render(<ProteinProgress day={proteinDay({ consumed_g: "75.0", remaining_g: "0" })} />);
    const maths = screen.getByRole("list", { name: /protein maths/i });
    expect(within(maths).getAllByRole("listitem")[2]).toHaveTextContent("Left0 g");
    expect(screen.getByText(/goal reached/i)).toBeInTheDocument();
  });

  it("caps the bar at 100%", () => {
    render(<ProteinProgress day={proteinDay({ consumed_g: "140.0", remaining_g: "0" })} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "70");
  });
});
