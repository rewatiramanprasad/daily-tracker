import { formatMoney } from "@/lib/format";

/** Where to go after logging in. Only paths on this site, so a link can't send you elsewhere. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return "/today";
  }
  return next;
}

export function inviteUrl(origin: string, token: string): string {
  return `${origin}/join/${encodeURIComponent(token)}`;
}

/** The WhatsApp message that carries an invite link. */
export function inviteMessage(
  friendName: string,
  myName: string | null,
  owes: string,
  url: string,
): string {
  const owed = Number(owes) > 0 ? ` (you owe ${formatMoney(owes)} so far)` : "";
  return [
    `Hi ${friendName} 👋`,
    `I track our shared expenses on Daily Tracker${owed}.`,
    "Join with this link to see every split and add your own:",
    url,
    ...(myName ? ["", `— ${myName}`] : []),
  ].join("\n");
}
