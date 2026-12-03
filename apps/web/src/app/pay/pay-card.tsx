"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { formatMoney } from "@/lib/format";
import { parsePayLink, upiUri } from "@/lib/upi";

/** Reads the link from the URL (anyone can edit it, so it's validated) and offers UPI apps. */
export function PayCard() {
  const link = parsePayLink(
    new URLSearchParams(useSearchParams()?.toString() ?? ""),
  );
  const [copied, setCopied] = useState(false);

  if (!link) {
    return (
      <p className="text-sm text-muted-foreground">
        This payment link isn&apos;t complete. Ask your friend to send it again.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-xl shadow-black/5">
      <div className="relative overflow-hidden bg-linear-to-br from-hero-money-from to-hero-money-to px-6 pt-6 pb-7 text-hero-foreground">
        <span
          aria-hidden
          className="pointer-events-none absolute -top-14 -right-10 size-40 rounded-full bg-white/10 blur-2xl"
        />
        <p className="relative text-sm font-medium opacity-90">
          {link.pn ? `${link.pn} is asking for` : "Payment request"}
        </p>
        <h1 className="relative font-display text-4xl font-extrabold tabular-nums">
          Pay {formatMoney(link.am)}
        </h1>
        {link.pn && <p className="relative mt-1 text-lg">to {link.pn}</p>}
        {link.tn && (
          <p className="relative mt-3 inline-block rounded-full bg-white/15 px-3 py-1 text-sm ring-1 ring-white/20">
            {link.tn}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-5 p-6">
        <a
          href={upiUri(link)}
          className="flex min-h-13 items-center justify-center rounded-2xl bg-primary px-4 font-display text-lg font-bold text-primary-foreground shadow-lg shadow-primary/25 transition hover:bg-primary/90 active:scale-[0.98]"
        >
          Open UPI app
        </a>
        <p className="-mt-2 text-center text-xs text-muted-foreground">
          GPay, PhonePe, Paytm, BHIM or your bank app. Check the name before you
          pay.
        </p>

        <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted px-3 py-2">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">UPI ID</p>
            <p className="truncate font-medium">{link.pa}</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(link.pa);
              setCopied(true);
            }}
            className="min-h-11 shrink-0 rounded-lg border border-border px-3 text-sm font-medium hover:bg-card"
          >
            {copied ? "Copied ✓" : "Copy UPI ID"}
          </button>
        </div>
      </div>
    </div>
  );
}
