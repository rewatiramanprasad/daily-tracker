"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { formatMoney } from "@/lib/format";
import { parsePayLink, upiUri } from "@/lib/upi";

/** Reads the link from the URL (anyone can edit it, so it's validated) and offers UPI apps. */
export function PayCard() {
  const link = parsePayLink(new URLSearchParams(useSearchParams()?.toString() ?? ""));
  const [copied, setCopied] = useState(false);

  if (!link) {
    return (
      <p className="text-sm text-muted-foreground">
        This payment link isn&apos;t complete. Ask your friend to send it again.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6">
      <div>
        <h1 className="text-3xl font-bold tabular-nums">Pay {formatMoney(link.am)}</h1>
        {link.pn && <p className="mt-1 text-lg">to {link.pn}</p>}
        {link.tn && <p className="text-sm text-muted-foreground">{link.tn}</p>}
      </div>

      <a
        href={upiUri(link)}
        className="flex min-h-12 items-center justify-center rounded-lg bg-primary px-4 text-lg font-semibold text-primary-foreground hover:bg-primary/90"
      >
        Open UPI app
      </a>
      <p className="-mt-2 text-center text-xs text-muted-foreground">
        GPay, PhonePe, Paytm, BHIM or your bank app. Check the name before you pay.
      </p>

      <div className="flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2">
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
  );
}
