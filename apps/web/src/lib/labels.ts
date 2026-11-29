import type { Schemas } from "@/lib/api/client";

export const PROTEIN_GOALS: Record<Schemas["ProteinGoal"], string> = {
  maintenance: "Maintenance (0.8 g per kg)",
  standard: "Standard (1 g per kg)",
  active: "Active (1.2 g per kg)",
  muscle_gain: "Muscle gain (1.6 g per kg)",
};

export const DIETS: Record<Schemas["DietType"], string> = {
  veg: "Vegetarian",
  vegan: "Vegan",
  eggetarian: "Eggetarian",
  nonveg: "Non-vegetarian",
};

export const MEALS: Record<Schemas["Meal"], string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
};

export const PAYMENT_MODES: Record<Schemas["PaymentMode"], string> = {
  upi: "UPI",
  cash: "Cash",
  card: "Card",
  netbanking: "Net banking",
  other: "Other",
};
