import { describe, expect, it } from "vitest";
import { addDays, dayStatus, monthGrid, WEEKDAYS } from "./calendar";

describe("monthGrid", () => {
  it("starts weeks on Monday and pads with nulls", () => {
    // 1 Nov 2026 is a Sunday, so the first week has 6 empty cells.
    const weeks = monthGrid(2026, 11);
    expect(WEEKDAYS[0]).toBe("Mon");
    expect(weeks[0]).toEqual([null, null, null, null, null, null, "2026-11-01"]);
    expect(weeks[1][0]).toBe("2026-11-02");
    expect(weeks.at(-1)).toEqual(["2026-11-30", null, null, null, null, null, null]);
    expect(weeks).toHaveLength(6);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it("contains every day exactly once", () => {
    const days = monthGrid(2028, 2).flat().filter(Boolean);
    expect(days).toHaveLength(29);
    expect(days[0]).toBe("2028-02-01");
    expect(days.at(-1)).toBe("2028-02-29");
  });

  it("needs no padding when the month starts on a Monday", () => {
    expect(monthGrid(2026, 6)[0][0]).toBe("2026-06-01");
  });
});

describe("addDays", () => {
  it("moves across month and year ends", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
});

describe("dayStatus", () => {
  const day = (protein_g: string | null) => ({ protein_g });

  it("is not-logged when nothing was eaten, even with a target", () => {
    expect(dayStatus(day(null), 70)).toBe("not-logged");
  });

  it("is met at or above the target", () => {
    expect(dayStatus(day("70.0"), 70)).toBe("met");
    expect(dayStatus(day("85.5"), 70)).toBe("met");
  });

  it("is partial below the target, including a real 0", () => {
    expect(dayStatus(day("69.9"), 70)).toBe("partial");
    expect(dayStatus(day("0.0"), 70)).toBe("partial");
  });

  it("is just logged when the user has no target yet", () => {
    expect(dayStatus(day("40.0"), null)).toBe("logged");
  });
});
