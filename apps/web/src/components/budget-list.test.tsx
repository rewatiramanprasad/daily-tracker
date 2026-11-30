import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { BudgetList } from "./budget-list";

const b = (o: Partial<Schemas["BudgetStatus"]>): Schemas["BudgetStatus"] => ({
  category_id: "c",
  name: "Food",
  limit: "1000.00",
  spent: "600.00",
  remaining: "400.00",
  percent: 60,
  status: "ok",
  ...o,
});

describe("BudgetList", () => {
  it("states each budget's status in words", () => {
    render(
      <BudgetList
        budgets={[
          b({ category_id: "1", name: "Travel", spent: "650.00", remaining: "-150.00", limit: "500.00", percent: 100, status: "over" }),
          b({ category_id: "2", name: "Food", spent: "850.00", remaining: "150.00", percent: 85, status: "near" }),
          b({ category_id: "3", name: "Health", spent: "100.00", remaining: "900.00", percent: 10, status: "ok" }),
        ]}
      />,
    );
    const rows = within(screen.getByRole("list", { name: /budgets/i })).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Travel");
    expect(rows[0]).toHaveTextContent("Over by ₹150.00");
    expect(rows[0]).toHaveTextContent("₹650.00 of ₹500.00");
    expect(rows[1]).toHaveTextContent("Near limit");
    expect(rows[1]).toHaveTextContent("₹150.00 left");
    expect(rows[2]).toHaveTextContent("On track");
    expect(rows[2]).toHaveTextContent("₹900.00 left");
  });

  it("exposes each bar's percent and marks the state", () => {
    render(<BudgetList budgets={[b({ name: "Food", percent: 85, status: "near" })]} />);
    const bar = screen.getByRole("progressbar", { name: "Food budget used" });
    expect(bar).toHaveAttribute("aria-valuenow", "85");
    expect(screen.getByRole("listitem")).toHaveAttribute("data-status", "near");
  });
});
