import { describe, expect, it } from "vitest";
import { linesFromItems } from "./pdf-lines";

describe("linesFromItems", () => {
  it("rebuilds lines top to bottom, left to right, from PDF text pieces", () => {
    // PDF y grows upwards; pieces arrive in any order.
    const lines = linesFromItems([
      { str: "₹20", x: 500, y: 700 },
      { str: "01 Nov, 2026", x: 40, y: 700 },
      { str: "Paid to Test Shop", x: 200, y: 700.6 },
      { str: "UPI Transaction ID: 111111111111", x: 200, y: 688 },
      { str: "05:49 PM", x: 40, y: 688 },
      { str: "", x: 0, y: 600 },
    ]);
    expect(lines).toEqual([
      "01 Nov, 2026  Paid to Test Shop  ₹20",
      "05:49 PM  UPI Transaction ID: 111111111111",
    ]);
  });
});
