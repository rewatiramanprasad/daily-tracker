import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { PayCard } from "./pay-card";
import { Skeleton } from "@/components/states";

// Public: friends open this from WhatsApp without an account. Not indexed by search engines.
export const metadata: Metadata = {
  title: "Pay by UPI · Daily Tracker",
  robots: { index: false, follow: false },
};

export default function PayPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 px-6 py-16">
      <Suspense fallback={<Skeleton />}>
        <PayCard />
      </Suspense>
      <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <Logo size={16} decorative /> Sent with Daily Tracker
      </p>
    </main>
  );
}
