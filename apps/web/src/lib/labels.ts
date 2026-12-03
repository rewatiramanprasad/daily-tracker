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

/** Sun signs with symbol and date range, so people who don't know theirs can find it. */
export const ZODIAC_SIGNS: Record<Schemas["ZodiacSign"], string> = {
  aries: "♈ Aries (21 Mar – 19 Apr)",
  taurus: "♉ Taurus (20 Apr – 20 May)",
  gemini: "♊ Gemini (21 May – 20 Jun)",
  cancer: "♋ Cancer (21 Jun – 22 Jul)",
  leo: "♌ Leo (23 Jul – 22 Aug)",
  virgo: "♍ Virgo (23 Aug – 22 Sep)",
  libra: "♎ Libra (23 Sep – 22 Oct)",
  scorpio: "♏ Scorpio (23 Oct – 21 Nov)",
  sagittarius: "♐ Sagittarius (22 Nov – 21 Dec)",
  capricorn: "♑ Capricorn (22 Dec – 19 Jan)",
  aquarius: "♒ Aquarius (20 Jan – 18 Feb)",
  pisces: "♓ Pisces (19 Feb – 20 Mar)",
};

/** "cancer" → "♋ Cancer" */
export function signName(sign: Schemas["ZodiacSign"]): string {
  return ZODIAC_SIGNS[sign].split(" (")[0];
}
