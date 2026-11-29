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

export function formatGrams(grams: string | number): string {
  return `${Number(Number(grams).toFixed(1))} g`;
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
