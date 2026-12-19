import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { Skeleton } from "@/components/states";
import { JoinInvite } from "./join-invite";

// Opened from a WhatsApp invite; the token is private, so never indexed.
export const metadata: Metadata = {
  title: "Join your friend · Daily Tracker",
  robots: { index: false, follow: false },
};

// Not async: the token is only read inside the Suspense boundary, so the page shell prerenders.
export default function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 px-6 py-16">
      <Suspense fallback={<Skeleton />}>
        {params.then(({ token }) => (
          <JoinInvite token={token} />
        ))}
      </Suspense>
      <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <Logo size={16} decorative /> Daily Tracker
      </p>
    </main>
  );
}
