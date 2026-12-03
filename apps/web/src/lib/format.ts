/** YYYY-MM-DD in the user's own timezone (toISOString() would use UTC). */
export function toISODate(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
});

/** API money values arrive as decimal strings ("120.50"). */
export function formatMoney(amount: string | number): string {
  return inr.format(Number(amount));
}

const inrWhole = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** Whole rupees ("₹6,820") for headline numbers where space is tight. */
export function formatRupees(amount: string | number): string {
  return inrWhole.format(Math.round(Number(amount)));
}

export function formatGrams(grams: string | number): string {
  // Non-breaking space: "26 g" never splits across two lines.
  return `${Number(Number(grams).toFixed(1))}\u00a0g`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthName(month: number): string {
  return MONTHS[month - 1];
}

const FULL_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function monthLabel(year: number, month: number): string {
  return `${FULL_MONTHS[month - 1]} ${year}`;
}

/** First and last calendar day of a month (month is 1-12). */
export function monthRange(year: number, month: number): { from: string; to: string } {
  return {
    from: toISODate(new Date(year, month - 1, 1)),
    to: toISODate(new Date(year, month, 0)), // day 0 of next month = last day of this one
  };
}

/** "Today", "Yesterday", "28 Nov", or "31 Dec 2025" for another year. Dates are YYYY-MM-DD. */
export function friendlyDate(day: string, today: string = toISODate()): string {
  if (day === today) return "Today";
  const [ty, tm, td] = today.split("-").map(Number);
  if (day === toISODate(new Date(ty, tm - 1, td - 1))) return "Yesterday";
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${monthName(m)}${y === ty ? "" : ` ${y}`}`;
}
