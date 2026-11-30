import { describe, expect, it } from "vitest";
import { mealForHour } from "./meal";

describe("mealForHour", () => {
  it.each([
    [4, "breakfast"],
    [7, "breakfast"],
    [10, "breakfast"],
    [11, "lunch"],
    [15, "lunch"],
    [16, "snack"],
    [18, "snack"],
    [19, "dinner"],
    [23, "dinner"],
    [0, "dinner"], // late-night dinner still counts as dinner
    [3, "dinner"],
  ])("%i:00 is %s", (hour, meal) => {
    expect(mealForHour(hour)).toBe(meal);
  });
});
