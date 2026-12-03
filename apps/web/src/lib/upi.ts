/** UPI payment links (NPCI "upi://pay" intent), understood by GPay, PhonePe, Paytm and BHIM. */

export type PayLink = { pa: string; pn?: string; am: string; tn?: string };

const UPI_ID = /^[a-z0-9][a-z0-9._-]{1,99}@[a-z]{2,64}$/i;
const MAX_AMOUNT = 100000; // ₹1 lakh: the usual per-transaction UPI limit

export function isUpiId(value: string): boolean {
  return UPI_ID.test(value);
}

function query(params: Record<string, string | undefined>): string {
  return Object.entries(params)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${encodeURIComponent(v!)}`)
    .join("&");
}

/** Opens a UPI app with the payee and amount filled in. */
export function upiUri(link: PayLink): string {
  return `upi://pay?${query({
    pa: link.pa,
    pn: link.pn,
    am: Number(link.am).toFixed(2),
    cu: "INR",
    tn: link.tn,
  })}`;
}

/** WhatsApp only makes http(s) links tappable, so messages link here and the page opens UPI. */
export function payPageUrl(origin: string, link: PayLink): string {
  return `${origin}/pay?${query({ pa: link.pa, pn: link.pn, am: Number(link.am).toFixed(2), tn: link.tn })}`;
}

/** The pay page's input comes from a URL anyone can edit: accept only sane values. */
export function parsePayLink(params: URLSearchParams): PayLink | null {
  const pa = params.get("pa")?.trim() ?? "";
  const am = Number(params.get("am"));
  if (!isUpiId(pa) || !Number.isFinite(am) || am <= 0 || am > MAX_AMOUNT) return null;
  const pn = params.get("pn")?.trim().slice(0, 50) || undefined;
  const tn = params.get("tn")?.trim().slice(0, 50) || undefined;
  return { pa: pa.toLowerCase(), am: am.toFixed(2), ...(pn && { pn }), ...(tn && { tn }) };
}

/** "9876543210" → "98765 43210" */
export function formatMobile(mobile: string): string {
  return `${mobile.slice(0, 5)} ${mobile.slice(5)}`;
}
