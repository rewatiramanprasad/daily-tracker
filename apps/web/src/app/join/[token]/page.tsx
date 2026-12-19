import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { JoinInvite } from "./join-invite";

// Opened from a WhatsApp invite; the token is private, so never indexed.
export const metadata: Metadata = {
  title: "Join your friend · Daily Tracker",
  robots: { index: false, follow: false },
};

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 px-6 py-16">
      <JoinInvite token={token} />
      <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <Logo size={16} decorative /> Daily Tracker
      </p>
    </main>
  );
}
