"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card, ErrorMessage, SelectField } from "@/components/ui";
import { EmptyState, Skeleton } from "@/components/states";
import { formatMoney, monthLabel, monthRange } from "@/lib/format";
import {
  useFriends,
  useFriendStatement,
  useProfile,
  useSetSharePaid,
  useSettleUp,
} from "@/lib/queries";
import { shortDate, statementMessage, whatsappUrl } from "@/lib/split";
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
                {Number(f.owes) > 0 ? `${f.name} · owes ${formatMoney(f.owes)}` : f.name}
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
              <h2 id="statement-title" className="font-bold">
                {statement.data.friend.name}
              </h2>
              <span className="text-sm text-muted-foreground">{label}</span>
            </div>
            {statement.data.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nothing to share for this period.
              </p>
            ) : (
              <>
                <ul
                  aria-label={`What ${statement.data.friend.name} owes`}
                  className="flex flex-col divide-y divide-border"
                >
                  {statement.data.items.map((i) => {
                    const what = `${shortDate(i.spent_on)} ${i.category}`;
                    return (
                      <li
                        key={i.split_id}
                        className="flex items-center justify-between gap-3 py-2 text-sm"
                      >
                        <div className={i.paid ? "text-muted-foreground" : undefined}>
                          <p className="font-medium">{i.category}</p>
                          <p className="text-muted-foreground">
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
                          </p>
                          <Button
                            variant="ghost"
                            className="border border-border px-2 text-xs"
                            aria-label={`Mark ${what} as ${i.paid ? "not paid" : "paid"}`}
                            disabled={busy}
                            onClick={() => setPaid.mutate({ splitId: i.split_id, paid: !i.paid })}
                          >
                            {i.paid ? "Undo" : "Paid"}
                          </Button>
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
                <ErrorMessage error={setPaid.error ?? settle.error} />
                {Number(statement.data.total_share) === 0 ? (
                  <p className="text-sm font-medium text-success">
                    <span aria-hidden>🎉 </span>All paid up for this period.
                  </p>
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
