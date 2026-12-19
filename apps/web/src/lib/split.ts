import type { Schemas } from "@/lib/api/client";
import { formatMoney, monthName } from "@/lib/format";
import { formatMobile, payPageUrl } from "@/lib/upi";

/** Where the friend pays the user back. From the profile; origin = this site's address. */
export type Payee = {
  origin: string;
  name: string | null;
  upiId: string | null;
  mobile: string | null;
};

/**
 * Each friend's equal part of `total`, as "123.45" strings.
 * includeMe: the bill is shared with me too (I keep any odd paisa).
 * Otherwise I only paid for them, so their parts add up to the whole amount.
 */
export function equalShares(total: string, friends: number, includeMe: boolean): string[] {
  if (friends <= 0) return [];
  const paise = Math.round((Number(total) || 0) * 100);
  const people = includeMe ? friends + 1 : friends;
  const base = Math.floor(paise / people);
  const extra = includeMe ? 0 : paise - base * people;
  return Array.from({ length: friends }, (_, i) => ((base + (i < extra ? 1 : 0)) / 100).toFixed(2));
}

/** "2026-11-05" → "5 Nov" */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${monthName(m)}`;
}

/** Plain text a friend can read in WhatsApp: when, what, their part, and the total.
 *  Only shares not yet paid back. */
export function statementMessage(
  s: Schemas["FriendStatement"],
  period: string,
  payee?: Payee,
): string {
  const lines = s.items.filter((i) => !i.paid && i.direction !== "i_owe").map(
    (i) =>
      `• ${shortDate(i.spent_on)} · ${i.category}${i.note ? ` (${i.note})` : ""}: ` +
      `${formatMoney(i.share)} of ${formatMoney(i.total)}`,
  );
  return [
    `Hi ${s.friend.name} 👋`,
    `Here's what I paid for you (${period}):`,
    "",
    ...lines,
    "",
    `Total: ${formatMoney(s.total_share)}`,
    ...payLines(s.total_share, period, payee),
  ].join("\n");
}

function payLines(amount: string, period: string, payee?: Payee): string[] {
  if (!payee || (!payee.upiId && !payee.mobile)) return [];
  const lines = [""];
  if (payee.upiId) {
    const link = { pa: payee.upiId, pn: payee.name ?? undefined, am: amount, tn: period };
    lines.push(`Pay by UPI: ${payPageUrl(payee.origin, link)}`, `UPI ID: ${payee.upiId}`);
  }
  if (payee.mobile) lines.push(`GPay / PhonePe / Paytm: ${formatMobile(payee.mobile)}`);
  return lines;
}

/** wa.me opens WhatsApp (app or web) with the text filled in; you pick the chat. */
export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
