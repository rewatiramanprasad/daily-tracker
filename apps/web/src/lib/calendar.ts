import { toISODate } from "@/lib/format";

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** Parse "YYYY-MM-DD" as a local date (new Date("2026-11-01") would be UTC midnight). */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Weeks (Monday first) of ISO dates, with null for cells outside the month. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Sunday=0 → 6, Monday=1 → 0
  const cells: (string | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(toISODate(new Date(year, month - 1, d)));
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export type DayStatus = "met" | "partial" | "logged" | "not-logged";

/** Heatmap state for a day. Not logged is never treated as 0. */
export function dayStatus(day: { protein_g: string | null }, target: number | null): DayStatus {
  if (day.protein_g === null) return "not-logged";
  if (target === null) return "logged";
  return Number(day.protein_g) >= target ? "met" : "partial";
}
