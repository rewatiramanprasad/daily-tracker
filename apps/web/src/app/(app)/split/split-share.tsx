"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card, ErrorMessage, Field, SelectField } from "@/components/ui";
import { EmptyState, Skeleton } from "@/components/states";
import { formatMoney, monthLabel, monthRange } from "@/lib/format";
import type { Schemas } from "@/lib/api/client";
import { inviteMessage, inviteUrl } from "@/lib/invite";
import {
  useAnswerClaim,
  useClaimPaid,
  useCreateInvite,
  useDisconnectFriend,
  useFriends,
  useFriendStatement,
  useProfile,
  useSetSharePaid,
  useSettleUp,
} from "@/lib/queries";
import { shortDate, statementMessage, whatsappUrl } from "@/lib/split";
import { upiUri } from "@/lib/upi";
import { useToday } from "@/lib/use-today";

type Period = "today" | "this-month" | "last-month";

const PERIODS: Record<Period, string> = {
  today: "Today",
  "this-month": "This month",
  "last-month": "Last month",
};

/** The dates a period covers, and how the message names it. */
function periodRange(period: Period, today: string) {
  const [y, m] = today.split("-").map(Number);
  if (period === "today") return { from: today, to: today, label: shortDate(today) };
  const date = new Date(y, m - 1 - (period === "last-month" ? 1 : 0), 1);
  const [year, month] = [date.getFullYear(), date.getMonth() + 1];
  return { ...monthRange(year, month), label: monthLabel(year, month) };
}

/** Waits for the browser's date (see useToday), then renders the page. */
export function SplitShare({ today: override }: { today?: string }) {
  const today = useToday(override);
  if (!today) return <Skeleton />;
  return <Share today={today} />;
}

function Share({ today }: { today: string }) {
  const friends = useFriends();
  const me = useProfile();
  const [friendId, setFriendId] = useState("");
  const [period, setPeriod] = useState<Period>("this-month");
  const { from, to, label } = periodRange(period, today);

  const list = friends.data ?? [];
  const friend = list.find((f) => f.id === friendId) ?? list[0];
  const statement = useFriendStatement(friend?.id, from, to);
  const setPaid = useSetSharePaid();
  const settle = useSettleUp();
  const busy = setPaid.isPending || settle.isPending;

  if (friends.isPending) return <Skeleton />;
  if (friends.isError) return <ErrorMessage error={friends.error} />;
  if (list.length === 0) {
    return (
      <Card>
        <EmptyState
          emoji="👥"
          title="No splits yet"
          action={{ label: "Split an expense", href: "/expenses" }}
        >
          Split an expense on the Expenses page (tick “Split with friends”) and your friends show up
          here. Then send each one what they owe on WhatsApp.
        </EmptyState>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label="Friend"
            value={friend?.id ?? ""}
            onChange={(e) => setFriendId(e.target.value)}
          >
            {list.map((f) => (
              <option key={f.id} value={f.id}>
                {pickerLabel(f)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Period"
            value={period}
            onChange={(e) => setPeriod(e.target.value as Period)}
          >
            {Object.entries(PERIODS).map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </SelectField>
        </div>
      </Card>

      <Card>
        {statement.isPending ? (
          <Skeleton />
        ) : statement.isError ? (
          <ErrorMessage error={statement.error} />
        ) : (
          <section aria-labelledby="statement-title" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="statement-title" className="flex items-center gap-2 font-bold">
                {statement.data.friend.name}
                {statement.data.linked && (
                  <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary-soft-foreground">
                    ✓ Connected
                  </span>
                )}
              </h2>
              <span className="text-sm text-muted-foreground">{label}</span>
            </div>
            {friend && (
              <Connection
                key={friend.id}
                friend={friend}
                linked={statement.data.linked}
                myName={me.data?.display_name ?? null}
              />
            )}
            {statement.data.items.length === 0 ? (
              <>
                <p className="text-sm text-muted-foreground">
                  Nothing to share for this period.
                </p>
                {/* A claim can be for another month; it still needs an answer. */}
                {statement.data.claim && (
                  <Balance key={statement.data.friend.id} statement={statement.data} from={from} to={to} />
                )}
              </>
            ) : (
              <>
                <ul
                  aria-label={
                    statement.data.linked
                      ? `Between you and ${statement.data.friend.name}`
                      : `What ${statement.data.friend.name} owes`
                  }
                  className="flex flex-col divide-y divide-border"
                >
                  {statement.data.items.map((i) => {
                    const what = `${shortDate(i.spent_on)} ${i.category}`;
                    const mine = i.direction === "i_owe";
                    return (
                      <li
                        key={i.split_id}
                        className="flex items-center justify-between gap-3 py-2 text-sm"
                      >
                        <div className={i.paid ? "text-muted-foreground" : undefined}>
                          <p className="font-medium">{i.category}</p>
                          <p className="text-muted-foreground">
                            {statement.data.linked &&
                              (mine ? "You owe · " : `${statement.data.friend.name} owes · `)}
                            {shortDate(i.spent_on)}
                            {i.note ? ` · ${i.note}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <p className="text-right">
                            <span className={i.paid ? "font-medium line-through" : "font-medium"}>
                              {formatMoney(i.share)}
                            </span>
                            <span className="text-muted-foreground"> of {formatMoney(i.total)}</span>
                            {i.paid && (
                              <span className="block text-xs font-medium text-success">Paid ✓</span>
                            )}
                            {i.claimed && (
                              <span className="block text-xs font-medium text-muted-foreground">
                                ⏳ Waiting
                              </span>
                            )}
                          </p>
                          {/* Only whoever paid can mark a share paid back. */}
                          {!mine && (
                            <Button
                              variant="ghost"
                              className="border border-border px-2 text-xs"
                              aria-label={`Mark ${what} as ${i.paid ? "not paid" : "paid"}`}
                              disabled={busy}
                              onClick={() => setPaid.mutate({ splitId: i.split_id, paid: !i.paid })}
                            >
                              {i.paid ? "Undo" : "Paid"}
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <div className="flex flex-col items-end gap-0.5 tabular-nums">
                  {Number(statement.data.total_paid) > 0 && (
                    <p className="text-sm text-muted-foreground">
                      Paid back: {formatMoney(statement.data.total_paid)}
                    </p>
                  )}
                  <p className="font-semibold">
                    {Number(statement.data.total_paid) > 0 ? "Still owes" : "Total"}:{" "}
                    {formatMoney(statement.data.total_share)}
                  </p>
                </div>
                {statement.data.linked && (
                  <Balance key={statement.data.friend.id} statement={statement.data} from={from} to={to} />
                )}
                <ErrorMessage error={setPaid.error ?? settle.error} />
                {Number(statement.data.total_share) === 0 ? (
                  Number(statement.data.i_owe) === 0 && (
                  <p className="text-sm font-medium text-success">
                    <span aria-hidden>🎉 </span>All paid up for this period.
                  </p>
                  )
                ) : (
                  <>
                    <a
                      href={whatsappUrl(
                        statementMessage(statement.data, label, {
                          origin: window.location.origin,
                          name: me.data?.display_name ?? null,
                          upiId: me.data?.upi_id ?? null,
                          mobile: me.data?.upi_mobile ?? null,
                        }),
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Send to ${statement.data.friend.name} on WhatsApp`}
                      className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-medium text-primary-foreground hover:bg-primary/90"
                    >
                      <span aria-hidden>💬</span>
                      Send on WhatsApp
                    </a>
                    {me.data && !me.data.upi_id && !me.data.upi_mobile && (
                      <p className="text-center text-sm text-muted-foreground">
                        <Link href="/settings" className="font-medium text-primary underline">
                          Add your UPI ID
                        </Link>{" "}
                        so friends can pay you back in one tap.
                      </p>
                    )}
                    <Button
                      variant="ghost"
                      className="border border-border"
                      disabled={busy}
                      onClick={() => settle.mutate({ friendId: statement.data.friend.id, from, to })}
                    >
                      {statement.data.friend.name} paid it all back
                    </Button>
                  </>
                )}
              </>
            )}
          </section>
        )}
      </Card>
    </div>
  );
}

type Friend = Schemas["FriendSummary"];

/** "Rahul · owes ₹190.00", or for a connected friend the balance either way. */
function pickerLabel(f: Friend): string {
  if (f.claim_pending) return `${f.name} · 💸 says paid`;
  const net = Number(f.owes) - Number(f.i_owe ?? 0);
  if (net > 0) return `${f.name} · owes ${formatMoney(net)}`;
  if (net < 0) return `${f.name} · you owe ${formatMoney(-net)}`;
  return f.name;
}

/** Who owes whom overall for this period: pay by UPI and say "I've paid", or confirm a
 *  friend's payment. UPI apps can't tell a website the payment went through, so we ask. */
function Balance({
  statement: s,
  from,
  to,
}: {
  statement: Schemas["FriendStatement"];
  from: string;
  to: string;
}) {
  const net = Number(s.net);
  const name = s.friend.name;
  const pay = s.pay_to;
  const owe = formatMoney(-net);
  const claim = useClaimPaid();
  const answer = useAnswerClaim();
  const [asking, setAsking] = useState(false);
  const [utr, setUtr] = useState("");

  if (s.claim?.by === "them") {
    return (
      <div className="flex flex-col gap-2 rounded-2xl bg-money-soft px-4 py-3 text-money-soft-foreground">
        <p className="font-semibold">
          <span aria-hidden>💸 </span>
          {name} says they paid you {formatMoney(s.claim.amount)}
        </p>
        {s.claim.utr && <p className="text-sm">UPI ref: {s.claim.utr}</p>}
        <p className="text-sm">Check your bank or UPI app, then confirm.</p>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={answer.isPending}
            onClick={() => answer.mutate({ friendId: s.friend.id, confirm: true })}
          >
            Confirm, I got it ✓
          </Button>
          <Button
            variant="ghost"
            className="border border-border"
            disabled={answer.isPending}
            onClick={() => answer.mutate({ friendId: s.friend.id, confirm: false })}
          >
            Not received
          </Button>
        </div>
        <ErrorMessage error={answer.error} />
      </div>
    );
  }

  if (s.claim?.by === "me") {
    return (
      <div className="rounded-2xl bg-muted px-4 py-3">
        <p className="font-semibold">
          <span aria-hidden>⏳ </span>Waiting for {name} to confirm {formatMoney(s.claim.amount)}
        </p>
        <p className="text-sm text-muted-foreground">
          {name} got a notification. It&apos;s settled once they confirm.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-muted px-4 py-3">
      <p className="font-semibold">
        {net > 0
          ? `${name} owes you ${formatMoney(net)} overall`
          : net < 0
            ? `You owe ${name} ${owe} overall`
            : "You're all square 🤝"}
      </p>
      {net < 0 && pay?.upi_id && !asking && (
        <a
          href={upiUri({ pa: pay.upi_id, pn: pay.name, am: String(-net), tn: "Daily Tracker" })}
          aria-label={`Pay ${name} ${owe} by UPI`}
          onClick={() => setAsking(true)}
          className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-money px-4 font-semibold text-white hover:bg-money/90"
        >
          <span aria-hidden>💸</span>
          Pay by UPI
        </a>
      )}
      {net < 0 && !pay?.upi_id && pay?.upi_mobile && !asking && (
        <p className="text-sm text-muted-foreground">
          Pay {name} on GPay / PhonePe / Paytm: {pay.upi_mobile}
        </p>
      )}
      {net < 0 && !asking && (
        <button
          type="button"
          onClick={() => setAsking(true)}
          className="min-h-11 w-fit text-sm font-medium text-primary underline"
        >
          I&apos;ve already paid
        </button>
      )}
      {net < 0 && asking && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            claim.mutate({ friendId: s.friend.id, from, to, utr: utr.trim() || undefined });
          }}
        >
          <p className="text-sm font-medium">Did the payment go through?</p>
          <Field
            label="UPI ref / UTR (optional)"
            inputMode="numeric"
            pattern="[A-Za-z0-9]{6,30}"
            maxLength={30}
            placeholder="e.g. 432112345678"
            value={utr}
            onChange={(e) => setUtr(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={claim.isPending}>
              Yes, I&apos;ve paid {owe}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setAsking(false)}>
              Not yet
            </Button>
          </div>
          <ErrorMessage error={claim.error} />
        </form>
      )}
    </div>
  );
}

/** Invite a friend to the app, or disconnect one who joined. */
function Connection({
  friend,
  linked,
  myName,
}: {
  friend: Friend;
  linked: boolean;
  myName: string | null;
}) {
  const create = useCreateInvite();
  const disconnect = useDisconnectFriend();
  const [confirming, setConfirming] = useState(false);

  if (linked) {
    return confirming ? (
      <div className="flex flex-col gap-2 rounded-2xl border border-border p-3 text-sm">
        <p>
          Stop sharing splits with {friend.name}? You both keep your own history.
        </p>
        <div className="flex gap-2">
          <Button
            variant="danger"
            disabled={disconnect.isPending}
            onClick={() => disconnect.mutate(friend.id, { onSuccess: () => setConfirming(false) })}
          >
            Yes, disconnect
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
        <ErrorMessage error={disconnect.error} />
      </div>
    ) : (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        aria-label={`Disconnect ${friend.name}`}
        className="w-fit text-xs font-medium text-muted-foreground underline"
      >
        Disconnect
      </button>
    );
  }

  if (create.data) {
    const url = inviteUrl(window.location.origin, create.data.token);
    return (
      <div className="flex flex-col gap-2 rounded-2xl bg-primary-soft p-3 text-sm text-primary-soft-foreground">
        <p>
          Invite ready. It works once, for 14 days. When {friend.name} accepts, you&apos;ll both
          see the splits between you.
        </p>
        <a
          href={whatsappUrl(inviteMessage(friend.name, myName, friend.owes, url))}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Send invite on WhatsApp"
          className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-medium text-primary-foreground hover:bg-primary/90"
        >
          <span aria-hidden>💬</span>
          Send invite on WhatsApp
        </a>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="ghost"
        className="w-fit border border-border text-sm"
        disabled={create.isPending}
        aria-label={`Invite ${friend.name} to the app`}
        onClick={() => create.mutate(friend.id)}
      >
        <span aria-hidden>📨</span> Invite {friend.name} to see this
      </Button>
      <ErrorMessage error={create.error} />
    </div>
  );
}
