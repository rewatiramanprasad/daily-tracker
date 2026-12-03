"use client";

import { useState } from "react";
import { Bar } from "@/components/bar";
import { BudgetList } from "@/components/budget-list";
import { CalendarIcon, ChartIcon, WalletIcon } from "@/components/icons";
import { Button, Card, CardHeader, ErrorMessage, cx } from "@/components/ui";
import type { Schemas } from "@/lib/api/client";
import { formatMoney, monthLabel, monthName } from "@/lib/format";
import { useBudgetStatus, useMonthlySummary, useYearlySummary } from "@/lib/queries";
import { useToday } from "@/lib/use-today";

type View = "month" | "year";

/** Waits for the browser's date (see useToday), then renders the page. */
export function SpendingReport({ today: override }: { today?: string }) {
  const today = useToday(override);
  if (!today) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return <Report today={today} />;
}

function Report({ today }: { today: string }) {
  const [thisYear, thisMonth] = today.split("-").map(Number);
  const [view, setView] = useState<View>("month");
  const [year, setYear] = useState(thisYear);
  const [month, setMonth] = useState(thisMonth);

  const monthly = useMonthlySummary(year, month);
  const budgets = useBudgetStatus(year, month);
  const yearly = useYearlySummary(year, view === "year");
  const summary = view === "month" ? monthly : yearly;

  const atLatest = view === "month" ? year === thisYear && month === thisMonth : year === thisYear;
  const period = view === "month" ? "month" : "year";

  function shift(delta: number) {
    if (view === "year") return setYear(year + delta);
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  }

  return (
    <div className="flex flex-col gap-6">
      <div role="tablist" aria-label="Report period" className="flex gap-1">
        {(["month", "year"] as const).map((v) => (
          <button
            key={v}
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={cx(
              "min-h-11 rounded-xl px-5 text-sm font-semibold",
              view === v
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            {v === "month" ? "Month" : "Year"}
          </button>
        ))}
      </div>

      <Card>
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" aria-label={`Previous ${period}`} onClick={() => shift(-1)}>
            ←
          </Button>
          <div className="text-center">
            <h2 className="font-semibold">
              {view === "month" ? monthLabel(year, month) : String(year)}
            </h2>
            {summary.data && <p className="text-2xl font-bold">{formatMoney(summary.data.total)}</p>}
          </div>
          <Button
            variant="ghost"
            aria-label={`Next ${period}`}
            disabled={atLatest}
            onClick={() => shift(1)}
          >
            →
          </Button>
        </div>
      </Card>

      {summary.isPending ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : summary.isError ? (
        <ErrorMessage error={summary.error} />
      ) : (
        <>
          {view === "year" && yearly.data && <MonthBars months={yearly.data.by_month} />}
          {view === "month" && budgets.data && budgets.data.length > 0 && (
            <Card>
              <CardHeader title="Budgets" icon={<ChartIcon />} tone="money" />
              <BudgetList budgets={budgets.data} />
            </Card>
          )}
          <CategoryBreakdown total={summary.data.total} categories={summary.data.by_category} />
        </>
      )}
    </div>
  );
}

function CategoryBreakdown({
  total,
  categories,
}: {
  total: string;
  categories: Schemas["CategoryTotal"][];
}) {
  if (categories.length === 0) {
    return <p className="text-sm text-muted-foreground">No spending in this period.</p>;
  }
  const grand = Number(total);
  const max = Math.max(...categories.map((c) => Number(c.total)));
  return (
    <Card>
      <CardHeader title="By category" icon={<WalletIcon />} tone="money" />
      <ul aria-label="By category" className="flex flex-col gap-4">
        {categories.map((c) => (
          <li key={c.category_id} className="flex flex-col gap-1">
            <div className="flex justify-between text-sm">
              <span className="font-medium">{c.name}</span>
              <span>
                {formatMoney(c.total)}{" "}
                <span className="text-muted-foreground">{Math.round((Number(c.total) / grand) * 100)}%</span>
              </span>
            </div>
            <Bar value={Number(c.total)} max={max} />
            {c.subcategories.length > 0 && (
              <ul className="mt-1 flex flex-col gap-0.5 pl-3 text-sm text-muted-foreground">
                {c.subcategories.map((s) => (
                  <li key={s.category_id} className="flex justify-between">
                    <span>{s.name}</span>
                    <span>{formatMoney(s.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function MonthBars({ months }: { months: Schemas["MonthTotal"][] }) {
  const max = Math.max(...months.map((m) => Number(m.total)));
  return (
    <Card>
      <CardHeader title="By month" icon={<CalendarIcon />} tone="money" />
      <ul aria-label="By month" className="flex flex-col gap-2">
        {months.map((m) => (
          <li key={m.month} className="grid grid-cols-[3rem_1fr_7rem] items-center gap-3 text-sm">
            <span>{monthName(m.month)}</span>
            <Bar value={Number(m.total)} max={max} />
            <span className="text-right">{formatMoney(m.total)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
