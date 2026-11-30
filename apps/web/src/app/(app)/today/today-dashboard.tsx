"use client";

import Link from "next/link";
import { BudgetList } from "@/components/budget-list";
import { HabitRow } from "@/components/habit-row";
import { OutfitCard } from "@/components/outfit-card";
import { ProteinProgress } from "@/components/protein-progress";
import { Card, ErrorMessage } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { nextAction } from "@/lib/next-action";
import {
  useBudgetStatus,
  useExpenses,
  useHabits,
  useMonthlySummary,
  useProfile,
  useProteinDay,
  useSetHabitCount,
} from "@/lib/queries";
import { useToday } from "@/lib/use-today";

const linkClass = "text-sm font-medium text-primary hover:underline";

/** Waits for the browser's date (see useToday), then renders the page. */
export function TodayDashboard({ today: override }: { today?: string }) {
  const today = useToday(override);
  if (!today) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return <Dashboard today={today} />;
}

function Dashboard({ today }: { today: string }) {
  const [year, month] = today.split("-").map(Number);
  const profile = useProfile();
  const protein = useProteinDay(today);
  const spentToday = useExpenses(today, today);
  const thisMonth = useMonthlySummary(year, month);
  const budgets = useBudgetStatus(year, month);

  const name = profile.data?.display_name;
  const todayTotal = (spentToday.data ?? []).reduce((sum, e) => sum + Number(e.amount), 0);
  const next =
    profile.data && protein.data && spentToday.data
      ? nextAction({
          hasWeight: profile.data.weight_kg !== null,
          proteinLogged: protein.data.logs.length > 0,
          remainingG: Number(protein.data.remaining_g ?? 0),
          expensesToday: spentToday.data.length,
        })
      : null;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{name ? `Hi, ${name}` : "Hi!"}</h1>

      {next && (
        <Link
          href={next.href}
          className="flex min-h-16 items-center justify-between gap-4 rounded-xl bg-primary px-5 py-3 text-primary-foreground shadow-sm hover:bg-primary/90"
        >
          <span className="flex flex-col">
            <span className="text-lg font-semibold">{next.label}</span>
            <span className="text-sm opacity-90">{next.hint}</span>
          </span>
          <span aria-hidden className="text-2xl">
            →
          </span>
        </Link>
      )}

      <HabitsCard today={today} />

      <OutfitCard today={today} />

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Protein today</h2>
          <Link href="/protein" className={linkClass}>
            Log food
          </Link>
        </div>
        {protein.isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : protein.isError ? (
          <ErrorMessage error={protein.error} />
        ) : (
          <ProteinProgress day={protein.data} />
        )}
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Spending</h2>
          <Link href="/expenses" className={linkClass}>
            Add expense
          </Link>
        </div>
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-sm text-muted-foreground">Today</dt>
            <dd className="text-2xl font-bold">
              {spentToday.isPending ? (
                "…"
              ) : spentToday.data?.length ? (
                formatMoney(todayTotal)
              ) : (
                <span className="text-base font-medium text-muted-foreground">Nothing spent yet</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">This month</dt>
            <dd className="text-2xl font-bold">
              {thisMonth.data ? formatMoney(thisMonth.data.total) : "…"}
            </dd>
          </div>
        </dl>
        <ErrorMessage error={spentToday.error ?? thisMonth.error} />
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold">Budgets this month</h2>
        {budgets.isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : budgets.isError ? (
          <ErrorMessage error={budgets.error} />
        ) : budgets.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No budgets yet.{" "}
            <Link href="/settings" className={linkClass}>
              Set monthly budgets
            </Link>
          </p>
        ) : (
          <BudgetList budgets={budgets.data} />
        )}
      </Card>
    </div>
  );
}

/** Water and habits for today, loggable right here (deleting lives on the Habits page). */
function HabitsCard({ today }: { today: string }) {
  const habits = useHabits(today);
  const setCount = useSetHabitCount(today);
  return (
    <Card>
      <section aria-labelledby="today-habits-title">
        <div className="flex items-center justify-between">
          <h2 id="today-habits-title" className="font-semibold">
            Habits
          </h2>
          <Link href="/habits" className={linkClass}>
            All habits
          </Link>
        </div>
        {habits.isPending ? (
          <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
        ) : habits.isError ? (
          <ErrorMessage error={habits.error} />
        ) : habits.data.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            <Link href="/habits" className={linkClass}>
              Track water
            </Link>{" "}
            and daily habits, and build streaks.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {habits.data.map((h) => (
              <HabitRow
                key={h.id}
                habit={h}
                onCount={(count) => setCount.mutate({ habitId: h.id, count })}
              />
            ))}
          </div>
        )}
        <ErrorMessage error={setCount.error} />
      </section>
    </Card>
  );
}
