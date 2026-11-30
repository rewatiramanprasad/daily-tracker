import type { Schemas } from "@/lib/api/client";

/** A sensible default meal for the time of day (Indian meal times; late dinners included). */
export function mealForHour(hour: number): Schemas["Meal"] {
  if (hour >= 4 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 19) return "snack";
  return "dinner";
}
