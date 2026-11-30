import type { Metadata } from "next";
import { Suspense } from "react";
import { PayCard } from "./pay-card";

// Public: friends open this from WhatsApp without an account. Not indexed by search engines.
export const metadata: Metadata = {
  title: "Pay by UPI · Daily Tracker",
  robots: { index: false, follow: false },
};

export default function PayPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 px-6 py-16">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <PayCard />
      </Suspense>
      <p className="text-center text-xs text-muted-foreground">Sent with Daily Tracker</p>
    </main>
  );
}
