import { formatGrams } from "@/lib/format";

export type NextAction = { label: string; hint: string; href: string };

/** The single most useful thing to do next on the Today page. */
export function nextAction(state: {
  hasWeight: boolean;
  proteinLogged: boolean;
  remainingG: number;
  expensesToday: number;
}): NextAction {
  if (!state.hasWeight) {
    return {
      label: "Set your weight",
      hint: "Your daily protein target is based on it",
      href: "/settings",
    };
  }
  if (!state.proteinLogged) {
    return { label: "Log your first meal", hint: "Start today's protein count", href: "/protein" };
  }
  if (state.remainingG > 0) {
    return {
      label: "Log food",
      hint: `${formatGrams(state.remainingG)} protein to go today`,
      href: "/protein",
    };
  }
  if (state.expensesToday === 0) {
    return { label: "Add today's expenses", hint: "Protein goal done ✓", href: "/expenses" };
  }
  return { label: "See your month", hint: "All done for today ✓", href: "/calendar" };
}
