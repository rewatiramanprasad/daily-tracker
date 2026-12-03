"use client";

import Link from "next/link";
import { BudgetList } from "@/components/budget-list";
import { HabitRow } from "@/components/habit-row";
import { OutfitCard } from "@/components/outfit-card";
import { PageHero } from "@/components/page-hero";
import { ProteinProgress } from "@/components/protein-progress";
import {
  HabitIcon,
  ProteinIcon,
  WalletIcon,
  ChartIcon,
} from "@/components/icons";
import { Card, CardHeader, ErrorMessage } from "@/components/ui";
import { Skeleton } from "@/components/states";
import type { Schemas } from "@/lib/api/client";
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
import { useHabitCheer } from "@/lib/use-goal-celebration";
import { useToday } from "@/lib/use-today";

const linkClass = "text-sm font-medium text-primary hover:underline";
/** Card-header links: a full 44 px tap area on phones. */
const actionClass =
  "-my-2 inline-flex min-h-11 items-center px-1 text-sm font-semibold text-primary hover:underline";

/** Waits for the browser's date (see useToday), then renders the page. */
export function TodayDashboard({ today: override }: { today?: string }) {
  const today = useToday(override);
  if (!today) return <Skeleton />;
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
  const todayTotal = (spentToday.data ?? []).reduce(
    (sum, e) => sum + Number(e.amount),
    0,
  );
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
      <Glance today={today} name={name} protein={protein.data} next={next} />

      <HabitsCard today={today} />

      <Card>
        <CardHeader
          title="Protein today"
          icon={<ProteinIcon />}
          action={
            <Link href="/protein" className={actionClass}>
              Log food
            </Link>
          }
        />
        {protein.isPending ? (
          <Skeleton />
        ) : protein.isError ? (
          <ErrorMessage error={protein.error} />
        ) : (
          <ProteinProgress day={protein.data} />
        )}
      </Card>

      <Card>
        <CardHeader
          title="Spending"
          icon={<WalletIcon />}
          tone="money"
          action={
            <Link href="/expenses" className={actionClass}>
              Add expense
            </Link>
          }
        />
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-sm text-muted-foreground">Today</dt>
            <dd className="font-display text-2xl font-extrabold">
              {spentToday.isPending ? (
                "…"
              ) : spentToday.data?.length ? (
                formatMoney(todayTotal)
              ) : (
                <span className="text-base font-medium text-muted-foreground">
                  Nothing spent yet
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">This month</dt>
            <dd className="font-display text-2xl font-extrabold">
              {thisMonth.data ? formatMoney(thisMonth.data.total) : "…"}
            </dd>
          </div>
        </dl>
        <ErrorMessage error={spentToday.error ?? thisMonth.error} />
      </Card>
      <Card>
        <CardHeader
          title="Budgets this month"
          icon={<ChartIcon />}
          tone="money"
        />
        {budgets.isPending ? (
          <Skeleton />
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

      <OutfitCard today={today} />
    </div>
  );
}

function longDate(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

/** The gradient header: greeting, date, three rings and the one next step. */
function Glance({
  today,
  name,
  protein,
  next,
}: {
  today: string;
  name: string | null | undefined;
  protein: Schemas["ProteinDay"] | undefined;
  next: ReturnType<typeof nextAction> | null;
}) {
  const habits = useHabits(today).data;
  const water = habits?.find((h) => h.name.toLowerCase() === "water");
  const target = protein?.target_g ?? null;
  const eaten = Math.round(Number(protein?.consumed_g ?? 0));
  const done = habits?.filter((h) => h.done).length ?? 0;

  return (
    <PageHero
      eyebrow={longDate(today)}
      title={
        <>
          {name ? `Hi, ${name}` : "Hi!"}
          <span aria-hidden> 👋</span>
        </>
      }
      statsLabel="Today at a glance"
      stats={[
        {
          label: "Protein",
          emoji: "🥗",
          ring: { value: eaten, max: target ?? 0 },
          value: protein
            ? target === null
              ? "–"
              : `${eaten} / ${target} g`
            : "…",
        },
        {
          label: "Water",
          emoji: "💧",
          ring: { value: water?.count ?? 0, max: water?.target ?? 0 },
          value: !habits ? (
            "…"
          ) : water ? (
            `${water.count} / ${water.target}`
          ) : (
            <Link href="/habits" className="underline underline-offset-2">
              Add water
            </Link>
          ),
        },
        {
          label: "Habits",
          emoji: "🔥",
          ring: { value: done, max: habits?.length ?? 0 },
          value: !habits
            ? "…"
            : habits.length
              ? `${done} / ${habits.length}`
              : "–",
        },
      ]}
    >
      {next && (
        <Link
          href={next.href}
          className="flex min-h-14 items-center justify-between gap-4 rounded-2xl bg-white px-4 py-2.5 text-emerald-900 shadow-sm transition hover:bg-white/90 active:scale-[0.99]"
        >
          <span className="flex flex-col">
            <span className="font-display font-bold">{next.label}</span>
            <span className="text-sm text-emerald-800">{next.hint}</span>
          </span>
          <span aria-hidden className="text-xl">
            →
          </span>
        </Link>
      )}
    </PageHero>
  );
}

/** Water and habits for today, loggable right here (deleting lives on the Habits page). */
function HabitsCard({ today }: { today: string }) {
  const habits = useHabits(today);
  const setCount = useSetHabitCount(today);
  const cheer = useHabitCheer();
  return (
    <Card>
      <section aria-labelledby="today-habits-title">
        <CardHeader
          id="today-habits-title"
          title="Habits"
          icon={<HabitIcon />}
          tone="habit"
          action={
            <Link href="/habits" className={actionClass}>
              All habits
            </Link>
          }
        />
        {habits.isPending ? (
          <Skeleton className="mt-3" />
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
                onCount={(count) => {
                  setCount.mutate({ habitId: h.id, count });
                  cheer(h, count);
                }}
              />
            ))}
          </div>
        )}
        <ErrorMessage error={setCount.error} />
      </section>
    </Card>
  );
}
