"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/states";
import { useNotify } from "@/components/toast";
import { Button, ErrorMessage, SelectField } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { formatMoney } from "@/lib/format";
import { useAcceptInvite, useFriends, useInvite } from "@/lib/queries";

/** Opened from a friend's WhatsApp link: log in (or sign up), see what you share, accept. */
export function JoinInvite({ token }: { token: string }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace(`/login?next=${encodeURIComponent(`/join/${token}`)}`);
    }
  }, [loading, user, router, token]);

  if (loading || !user) return <Skeleton />;
  return <Invite token={token} />;
}

function Invite({ token }: { token: string }) {
  const router = useRouter();
  const notify = useNotify();
  const invite = useInvite(token);
  const friends = useFriends();
  const accept = useAcceptInvite(token);
  const [reuse, setReuse] = useState("");

  if (invite.isPending) return <Skeleton />;
  if (invite.isError) {
    return (
      <Panel emoji="⌛" title="This invite has expired or was already used">
        <p className="text-sm text-muted-foreground">
          Ask your friend to send a new one from their Split page.
        </p>
        <Link href="/today" className="mt-2 text-sm font-semibold text-primary underline">
          Go to Today
        </Link>
      </Panel>
    );
  }

  const { inviter_name: who, you_owe } = invite.data;
  const unlinked = (friends.data ?? []).filter((f) => !f.linked);

  return (
    <Panel emoji="🤝" title={`${who} wants to split with you`}>
      <p className="text-sm text-muted-foreground">
        Connect to see every expense {who} shares with you, pay back by UPI, and add splits of your
        own that {who} can see too.
      </p>
      {Number(you_owe) > 0 && (
        <div className="rounded-2xl bg-money-soft px-4 py-3 text-money-soft-foreground">
          <p className="text-sm font-medium">You owe {who} so far</p>
          <p className="font-display text-3xl font-extrabold">{formatMoney(you_owe)}</p>
        </div>
      )}
      {unlinked.length > 0 && (
        <SelectField
          label={`Save ${who} as`}
          value={reuse}
          onChange={(e) => setReuse(e.target.value)}
        >
          <option value="">A new friend called “{who}”</option>
          {unlinked.map((f) => (
            <option key={f.id} value={f.id}>
              My existing “{f.name}”
            </option>
          ))}
        </SelectField>
      )}
      <ErrorMessage error={accept.error} />
      <Button
        className="min-h-12 text-base"
        disabled={accept.isPending}
        onClick={() =>
          accept.mutate(reuse || null, {
            onSuccess: (f) => {
              notify(`You're connected with ${f.name}`, "🤝");
              router.push("/split");
            },
          })
        }
      >
        {accept.isPending ? "Connecting…" : "Accept and connect"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        🔒 {who} only sees the expenses you split with them, never the rest.
      </p>
    </Panel>
  );
}

function Panel({
  emoji,
  title,
  children,
}: {
  emoji: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby="join-title"
      className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-6 shadow-xl shadow-black/5"
    >
      <span aria-hidden className="text-4xl">
        {emoji}
      </span>
      <h1 id="join-title" className="font-display text-2xl font-extrabold">
        {title}
      </h1>
      {children}
    </section>
  );
}
