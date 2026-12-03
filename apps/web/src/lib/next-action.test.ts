import { describe, expect, it } from "vitest";
import { nextAction } from "./next-action";

const base = { hasWeight: true, proteinLogged: true, remainingG: 20, expensesToday: 1 };

describe("nextAction", () => {
  it("asks for weight first, since nothing else works without a target", () => {
    expect(nextAction({ ...base, hasWeight: false })).toMatchObject({
      label: "Set your weight",
      href: "/settings",
    });
  });

  it("asks for the first meal when nothing is logged today", () => {
    expect(nextAction({ ...base, proteinLogged: false, remainingG: 70 })).toMatchObject({
      label: "Log your first meal",
      href: "/protein",
    });
  });

  it("nudges towards the protein goal with the grams left", () => {
    expect(nextAction({ ...base, remainingG: 23.5 })).toMatchObject({
      label: "Log food",
      hint: "23.5\u00a0g protein to go today",
      href: "/protein",
    });
  });

  it("moves on to money once the protein goal is met", () => {
    expect(nextAction({ ...base, remainingG: 0, expensesToday: 0 })).toMatchObject({
      label: "Add today's expenses",
      href: "/expenses",
    });
  });

  it("points to the calendar when everything is done", () => {
    expect(nextAction({ ...base, remainingG: 0, expensesToday: 3 })).toMatchObject({
      label: "See your month",
      href: "/calendar",
    });
  });
});
