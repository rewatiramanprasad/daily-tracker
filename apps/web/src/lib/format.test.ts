import { describe, expect, it } from "vitest";
import { formatGrams, formatMoney, monthLabel, monthName, monthRange, toISODate } from "./format";

describe("toISODate", () => {
  it("uses the local calendar date, not UTC", () => {
    // 11:30 PM on 30 Nov local time is still the 30th, even where UTC has moved on.
    expect(toISODate(new Date(2026, 10, 30, 23, 30))).toBe("2026-11-30");
    expect(toISODate(new Date(2026, 0, 5, 0, 15))).toBe("2026-01-05");
  });
});

describe("formatMoney", () => {
  it("formats rupees with Indian digit grouping", () => {
    expect(formatMoney("123456.50")).toBe("₹1,23,456.50");
    expect(formatMoney("40")).toBe("₹40.00");
    expect(formatMoney("0.00")).toBe("₹0.00");
  });
});

describe("formatGrams", () => {
  it("drops a trailing .0", () => {
    expect(formatGrams("27.0")).toBe("27 g");
    expect(formatGrams("23.4")).toBe("23.4 g");
    expect(formatGrams(70)).toBe("70 g");
  });
});

describe("monthName", () => {
  it("names months 1-12", () => {
    expect(monthName(1)).toBe("Jan");
    expect(monthName(12)).toBe("Dec");
  });
});

describe("monthRange", () => {
  it("returns the first and last day, including February and leap years", () => {
    expect(monthRange(2026, 11)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(monthRange(2026, 2)).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(monthRange(2028, 2)).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(monthRange(2026, 12)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });
});

describe("monthLabel", () => {
  it("names the month in full", () => {
    expect(monthLabel(2026, 11)).toBe("November 2026");
  });
});
