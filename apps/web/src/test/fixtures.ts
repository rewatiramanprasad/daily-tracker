import type { Schemas } from "@/lib/api/client";

export function profile(overrides: Partial<Schemas["ProfileOut"]> = {}): Schemas["ProfileOut"] {
  return {
    id: "u1",
    email: "raman@test.dev",
    display_name: null,
    weight_kg: null,
    protein_goal: "standard",
    diet_type: "veg",
    zodiac_sign: null,
    currency: "INR",
    upi_id: null,
    upi_mobile: null,
    remind_water: false,
    remind_meals: false,
    ...overrides,
  };
}

export const FOODS: Schemas["FoodOut"][] = [
  {
    id: 1,
    name: "Paneer",
    protein_per_100g: "18.0",
    calories_per_100g: "265.0",
    diet_type: "veg",
    serving_g: 100,
    serving_label: "100 g",
  },
  {
    id: 2,
    name: "Moong / toor dal (cooked)",
    protein_per_100g: "7.0",
    calories_per_100g: "116.0",
    diet_type: "vegan",
    serving_g: 150,
    serving_label: "1 katori",
  },
  {
    id: 3,
    name: "Soya chunks (dry)",
    protein_per_100g: "52.0",
    calories_per_100g: "345.0",
    diet_type: "vegan",
    serving_g: 50,
    serving_label: "1/2 cup dry",
  },
];

export function proteinDay(overrides: Partial<Schemas["ProteinDay"]> = {}): Schemas["ProteinDay"] {
  return {
    date: "2026-11-30",
    target_g: 70,
    consumed_g: "18.0",
    remaining_g: "52.0",
    logs: [
      {
        id: "log-1",
        food_id: 1,
        food_name: "Paneer",
        quantity_g: 100,
        meal: "lunch",
        logged_on: "2026-11-30",
        protein_g: "18.0",
      },
    ],
    suggestions: [{ food: FOODS[2], servings: 2, protein_g: "52.0", in_fridge: false }],
    ...overrides,
  };
}

export const CATEGORIES: Schemas["CategoryOut"][] = [
  {
    id: "c-food",
    name: "Food",
    icon: null,
    children: [
      { id: "c-lunch", name: "Lunch", icon: null, children: [] },
      { id: "c-dinner", name: "Dinner", icon: null, children: [] },
    ],
  },
  {
    id: "c-travel",
    name: "Travel",
    icon: null,
    children: [{ id: "c-metro", name: "Metro", icon: null, children: [] }],
  },
];

export function expense(overrides: Partial<Schemas["ExpenseOut"]> = {}): Schemas["ExpenseOut"] {
  return {
    id: "e-1",
    category_id: "c-lunch",
    amount: "150.00",
    spent_on: "2026-11-30",
    payment_mode: "upi",
    note: null,
    splits: [],
    ...overrides,
  };
}

/** A calendar month where the given days have data; every other day is not logged. */
export function calendarMonth(
  year: number,
  month: number,
  data: Record<string, Partial<Schemas["CalendarDay"]>> = {},
  target: number | null = 70,
): Schemas["CalendarMonth"] {
  const days = new Date(year, month, 0).getDate();
  return {
    year,
    month,
    protein_target_g: target,
    days: Array.from({ length: days }, (_, i) => {
      const date = `${year}-${String(month).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
      return {
        date,
        protein_g: null,
        protein_logs: 0,
        spent: null,
        expense_count: 0,
        ...data[date],
      };
    }),
  };
}
