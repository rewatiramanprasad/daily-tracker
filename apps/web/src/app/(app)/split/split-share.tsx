"use client";

import { useState } from "react";
import { Card, ErrorMessage, SelectField } from "@/components/ui";
import { formatMoney, monthLabel, monthRange } from "@/lib/format";
import { useFriends, useFriendStatement } from "@/lib/queries";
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
  if (!today) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return <Share today={today} />;
}

function Share({ today }: { today: string }) {
  const friends = useFriends();
  const [friendId, setFriendId] = useState("");
  const [period, setPeriod] = useState<Period>("this-month");
  const { from, to, label } = periodRange(period, today);

  const list = friends.data ?? [];
  const friend = list.find((f) => f.id === friendId) ?? list[0];
  const statement = useFriendStatement(friend?.id, from, to);

  if (friends.isPending) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (friends.isError) return <ErrorMessage error={friends.error} />;
  if (list.length === 0) {
    return (
      <Card>
        <p className="text-sm text-muted-foreground">
          Split an expense on the Expenses page (tick “Split with friends”) and your friends show
          up here. Then send each one what they owe on WhatsApp.
        </p>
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
                {f.name}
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
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : statement.isError ? (
          <ErrorMessage error={statement.error} />
        ) : (
          <section aria-labelledby="statement-title" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="statement-title" className="font-semibold">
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
                  {statement.data.items.map((i) => (
                    <li key={i.expense_id} className="flex justify-between gap-4 py-2 text-sm">
                      <div>
                        <p className="font-medium">{i.category}</p>
                        <p className="text-muted-foreground">
                          {shortDate(i.spent_on)}
                          {i.note ? ` · ${i.note}` : ""}
                        </p>
                      </div>
                      <p className="text-right">
                        <span className="font-medium">{formatMoney(i.share)}</span>
                        <span className="text-muted-foreground"> of {formatMoney(i.total)}</span>
                      </p>
                    </li>
                  ))}
                </ul>
                <p className="text-right font-semibold tabular-nums">
                  Total: {formatMoney(statement.data.total_share)}
                </p>
                <a
                  href={whatsappUrl(statementMessage(statement.data, label))}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Send to ${statement.data.friend.name} on WhatsApp`}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <span aria-hidden>💬</span>
                  Send on WhatsApp
                </a>
              </>
            )}
          </section>
        )}
      </Card>
    </div>
  );
}
