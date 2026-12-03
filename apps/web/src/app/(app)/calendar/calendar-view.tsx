"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ProteinProgress } from "@/components/protein-progress";
import { Button, Card, ErrorMessage, cx } from "@/components/ui";
import type { Schemas } from "@/lib/api/client";
import {
  type DayStatus,
  WEEKDAYS,
  addDays,
  dayStatus,
  monthGrid,
  parseISODate,
} from "@/lib/calendar";
import { formatGrams, formatMoney, monthLabel } from "@/lib/format";
import { PAYMENT_MODES } from "@/lib/labels";
import {
  categoryLabels,
  useCalendar,
  useCategories,
  useExpenses,
  useProteinDay,
} from "@/lib/queries";
import { useSwipe } from "@/lib/use-swipe";
import { useToday } from "@/lib/use-today";

type View = "month" | "day";

/** Waits for the browser's date (see useToday), then renders the calendar. */
export function CalendarView({ today: override }: { today?: string }) {
  const today = useToday(override);
  if (!today) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return <Calendar today={today} />;
}

function Calendar({ today }: { today: string }) {
  const [view, setView] = useState<View>("month");
  const [selected, setSelected] = useState(today);
  // The month on screen. Opening a day or moving between days keeps it in sync.
  const [ym, setYm] = useState(() => yearMonth(today));

  function selectDay(iso: string) {
    setSelected(iso);
    setYm(yearMonth(iso));
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Calendar view" className="flex gap-1 self-start rounded-xl bg-muted p-1">
        {(["day", "month"] as const).map((v) => (
          <button
            key={v}
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={cx(
              "min-h-11 rounded-lg px-5 text-sm font-semibold",
              view === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
            )}
          >
            {v === "day" ? "Day" : "Month"}
          </button>
        ))}
      </div>

      {view === "month" ? (
        <MonthView
          today={today}
          year={ym.year}
          month={ym.month}
          onMonthChange={setYm}
          onOpenDay={(iso) => {
            selectDay(iso);
            setView("day");
          }}
        />
      ) : (
        <DayView today={today} date={selected} onDateChange={selectDay} />
      )}
    </div>
  );
}

function yearMonth(iso: string) {
  const [year, month] = iso.split("-").map(Number);
  return { year, month };
}

// ───────────────────────────── Month view ─────────────────────────────

const STATUS_STYLE: Record<DayStatus, string> = {
  met: "bg-primary text-primary-foreground",
  partial: "bg-primary-soft text-primary-soft-foreground",
  logged: "bg-primary-soft text-primary-soft-foreground",
  "not-logged": "bg-card text-foreground",
};

function MonthView({
  today,
  year,
  month,
  onMonthChange,
  onOpenDay,
}: {
  today: string;
  year: number;
  month: number;
  onMonthChange: (ym: { year: number; month: number }) => void;
  onOpenDay: (iso: string) => void;
}) {
  const calendar = useCalendar(year, month);
  const weeks = useMemo(() => monthGrid(year, month), [year, month]);
  const isCurrent = `${year}-${String(month).padStart(2, "0")}` === today.slice(0, 7);

  // Only use data for the month on screen (placeholderData may still hold the previous one).
  const data = calendar.data?.year === year && calendar.data.month === month ? calendar.data : null;
  const days = useMemo(
    () => new Map((data?.days ?? []).map((d) => [d.date, d])),
    [data],
  );
  const target = data?.protein_target_g ?? null;

  function shift(delta: number) {
    if (delta > 0 && isCurrent) return;
    const d = new Date(year, month - 1 + delta, 1);
    onMonthChange({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }
  const swipe = useSwipe({ onSwipeLeft: () => shift(1), onSwipeRight: () => shift(-1) });
  const label = monthLabel(year, month);

  return (
    <div className="flex flex-col gap-4" data-testid="calendar-swipe" {...swipe}>
      <Card className="p-3 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <Button variant="ghost" aria-label="Previous month" onClick={() => shift(-1)}>
            ←
          </Button>
          <h2 className="font-semibold">{label}</h2>
          <Button variant="ghost" aria-label="Next month" disabled={isCurrent} onClick={() => shift(1)}>
            →
          </Button>
        </div>

        <table role="grid" aria-label={label} className="w-full table-fixed border-separate border-spacing-1">
          <thead>
            <tr>
              {WEEKDAYS.map((d) => (
                <th key={d} role="columnheader" scope="col" className="pb-1 text-xs font-medium text-muted-foreground">
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, i) => (
              <tr key={i}>
                {week.map((iso, j) => (
                  <td key={iso ?? `blank-${i}-${j}`} className="p-0">
                    {iso && (
                      <DayCell
                        iso={iso}
                        day={days.get(iso)}
                        target={target}
                        isToday={iso === today}
                        isFuture={iso > today}
                        onOpen={() => onOpenDay(iso)}
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        <Legend hasTarget={target !== null} />
        <ErrorMessage error={calendar.error} />
      </Card>

      {data && <MonthSummary data={data} />}
    </div>
  );
}

function DayCell({
  iso,
  day,
  target,
  isToday,
  isFuture,
  onOpen,
}: {
  iso: string;
  day: Schemas["CalendarDay"] | undefined;
  target: number | null;
  isToday: boolean;
  isFuture: boolean;
  onOpen: () => void;
}) {
  const status = day ? dayStatus(day, target) : "not-logged";
  const dayNumber = Number(iso.slice(8));
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={isFuture}
      data-status={status}
      aria-current={isToday ? "date" : undefined}
      aria-label={describeDay(iso, day, target, status)}
      className={cx(
        "flex aspect-square min-h-11 w-full flex-col items-center justify-start gap-0.5 rounded-lg border border-border p-1 text-sm transition disabled:opacity-40",
        STATUS_STYLE[status],
        isToday && "ring-2 ring-foreground ring-offset-1 ring-offset-card",
      )}
    >
      <span className="font-semibold">
        {dayNumber}
        {status === "met" && <span aria-hidden> ✓</span>}
      </span>
      {day?.protein_g != null && (
        <span aria-hidden className="text-[10px] leading-none sm:text-xs">
          {formatGrams(day.protein_g)}
        </span>
      )}
      {day?.spent != null && (
        <span aria-hidden className="hidden text-[10px] leading-none opacity-80 sm:block sm:text-xs">
          {formatMoney(day.spent).replace(/\.00$/, "")}
        </span>
      )}
      {day?.spent != null && <span aria-hidden className="size-1 rounded-full bg-current sm:hidden" />}
    </button>
  );
}

function describeDay(
  iso: string,
  day: Schemas["CalendarDay"] | undefined,
  target: number | null,
  status: DayStatus,
): string {
  const d = parseISODate(iso);
  const name = `${d.getDate()} ${d.toLocaleString("en-IN", { month: "long" })}`;
  const protein =
    status === "not-logged"
      ? "protein not logged"
      : status === "met"
        ? `protein goal met, ${formatGrams(day!.protein_g!)}`
        : target !== null
          ? `${formatGrams(day!.protein_g!)} of ${formatGrams(target)} protein`
          : `${formatGrams(day!.protein_g!)} protein`;
  const spent = day?.spent != null ? `; spent ${formatMoney(day.spent)}` : "";
  return `${name}: ${protein}${spent}`;
}

function Legend({ hasTarget }: { hasTarget: boolean }) {
  const items = hasTarget
    ? [
        ["bg-primary", "Goal met ✓"],
        ["bg-primary-soft", "Some protein"],
        ["bg-card border border-border", "Not logged"],
      ]
    : [
        ["bg-primary-soft", "Logged"],
        ["bg-card border border-border", "Not logged"],
      ];
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map(([swatch, text]) => (
        <li key={text} className="flex items-center gap-1.5">
          <span aria-hidden className={cx("size-3 rounded", swatch)} />
          {text}
        </li>
      ))}
      <li className="flex items-center gap-1.5 sm:hidden">
        <span aria-hidden className="size-1 rounded-full bg-current" />
        Money spent
      </li>
    </ul>
  );
}

function MonthSummary({ data }: { data: Schemas["CalendarMonth"] }) {
  const logged = data.days.filter((d) => d.protein_g !== null);
  const met =
    data.protein_target_g === null
      ? null
      : logged.filter((d) => Number(d.protein_g) >= data.protein_target_g!).length;
  const spent = data.days.reduce((sum, d) => sum + Number(d.spent ?? 0), 0);
  return (
    <Card>
      <section aria-label="Month summary">
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-sm text-muted-foreground">
              {met === null ? "Days logged" : "Protein goal met"}
            </dt>
            <dd className="text-xl font-bold">
              {met === null ? logged.length : `${met} of ${logged.length}`}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Spent</dt>
            <dd className="text-xl font-bold">{formatMoney(spent)}</dd>
          </div>
        </dl>
      </section>
    </Card>
  );
}

// ───────────────────────────── Day view ─────────────────────────────

const linkClass = "text-sm font-medium text-primary hover:underline";

function DayView({
  today,
  date,
  onDateChange,
}: {
  today: string;
  date: string;
  onDateChange: (iso: string) => void;
}) {
  const protein = useProteinDay(date);
  const expenses = useExpenses(date, date);
  const categories = useCategories();
  const labels = useMemo(() => categoryLabels(categories.data ?? []), [categories.data]);
  const isToday = date === today;

  function shift(delta: number) {
    if (delta > 0 && isToday) return;
    onDateChange(addDays(date, delta));
  }
  const swipe = useSwipe({ onSwipeLeft: () => shift(1), onSwipeRight: () => shift(-1) });

  const heading = parseISODate(date).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const total = (expenses.data ?? []).reduce((sum, e) => sum + Number(e.amount), 0);

  return (
    <div className="flex flex-col gap-4" {...swipe}>
      <Card className="p-3 sm:p-5">
        <div className="flex items-center justify-between">
          <Button variant="ghost" aria-label="Previous day" onClick={() => shift(-1)}>
            ←
          </Button>
          <div className="text-center">
            <h2 className="font-semibold">{heading}</h2>
            {isToday && <p className="text-xs text-muted-foreground">Today</p>}
          </div>
          <Button variant="ghost" aria-label="Next day" disabled={isToday} onClick={() => shift(1)}>
            →
          </Button>
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold">Protein</h3>
          <Link href="/protein" className={linkClass}>
            Log food
          </Link>
        </div>
        {protein.isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : protein.isError ? (
          <ErrorMessage error={protein.error} />
        ) : (
          <>
            <ProteinProgress day={protein.data} />
            {protein.data.logs.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Nothing logged this day.</p>
            ) : (
              <ul aria-label="Food" className="mt-3 flex flex-col divide-y divide-border text-sm">
                {protein.data.logs.map((log) => (
                  <li key={log.id} className="flex justify-between gap-4 py-2">
                    <span>
                      {log.food_name}{" "}
                      <span className="text-muted-foreground">· {log.quantity_g} g</span>
                    </span>
                    <span className="font-medium">{formatGrams(log.protein_g)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold">
            Spent{expenses.data && expenses.data.length > 0 && ` · ${formatMoney(total)}`}
          </h3>
          <Link href="/expenses" className={linkClass}>
            Add expense
          </Link>
        </div>
        {expenses.isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : expenses.isError ? (
          <ErrorMessage error={expenses.error} />
        ) : expenses.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">No expenses this day.</p>
        ) : (
          <ul aria-label="Expenses" className="flex flex-col divide-y divide-border text-sm">
            {expenses.data.map((e) => (
              <li key={e.id} className="flex justify-between gap-4 py-2">
                <span>
                  {labels.get(e.category_id) ?? "Expense"}
                  <span className="text-muted-foreground">
                    {" "}
                    · {PAYMENT_MODES[e.payment_mode]}
                    {e.note ? ` · ${e.note}` : ""}
                  </span>
                </span>
                <span className="font-medium">{formatMoney(e.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
