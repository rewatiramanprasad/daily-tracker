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
    ...overrides,
  };
}
