"use client";

import Link from "next/link";
import { UploadIcon } from "@/components/icons";
import { PageHero, type HeroStat } from "@/components/page-hero";
import { formatGrams, formatRupees, monthLabel } from "@/lib/format";
import { DIETS, signName } from "@/lib/labels";
import {
  useCalendar,
  useExpenses,
  useFriends,
  useHabits,
  useMonthlySummary,
  useProfile,
  useProteinDay,
  useYearlySummary,
} from "@/lib/queries";
import { useToday } from "@/lib/use-today";

/** Value while loading. */
const DOTS = "…";

function ym(today: string) {
  const [year, month] = today.split("-").map(Number);
  return { year, month };
}

/** Each hero waits for the browser's date like the pages do (see useToday). */
function withToday(Hero: (p: { today: string }) => React.ReactNode) {
  return function WithToday({ today: override }: { today?: string }) {
    const today = useToday(override);
    return today ? <Hero today={today} /> : null;
  };
}

export const ProteinHero = withToday(function ProteinHero({ today }) {
  const day = useProteinDay(today).data;
  const target = day?.target_g ?? null;
  const eaten = Number(day?.consumed_g ?? 0);
  const left = Math.max(0, Number(day?.remaining_g ?? 0));
  const stats: HeroStat[] = [
    {
      label: "Eaten",
      emoji: "🥗",
      ring: { value: eaten, max: target ?? 0 },
      value: !day ? DOTS : target === null ? formatGrams(eaten) : `${Math.round(eaten)} / ${formatGrams(target)}`,
    },
    { label: "Left", emoji: left === 0 && day ? "🎉" : "🎯", value: !day ? DOTS : target === null ? "–" : formatGrams(left) },
    {
      label: day?.logs.length === 1 ? "Food logged" : "Foods logged",
      emoji: "🍽️",
      value: day ? day.logs.length : DOTS,
    },
  ];
  return <PageHero title="Protein" subtitle="Fuel your day, one meal at a time." stats={stats} />;
});

export const ExpensesHero = withToday(function ExpensesHero({ today }) {
  const { year, month } = ym(today);
  const spent = useExpenses(today, today).data;
  const summary = useMonthlySummary(year, month).data;
  const todayTotal = (spent ?? []).reduce((sum, e) => sum + Number(e.amount), 0);
  const top = summary?.by_category[0];
  const stats: HeroStat[] = [
    { label: "Today", emoji: "☀️", value: spent ? formatRupees(todayTotal) : DOTS },
    { label: "This month", emoji: "🗓️", value: summary ? formatRupees(summary.total) : DOTS },
    { label: "Top category", emoji: "🏷️", value: summary ? (top?.name ?? "–") : DOTS },
  ];
  return (
    <PageHero title="Expenses" tone="money" subtitle="Every rupee, in its place." stats={stats}>
      <Link
        href="/expenses/import"
        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/15 px-4 text-sm font-semibold text-hero-foreground ring-1 ring-white/25 backdrop-blur-sm hover:bg-white/25"
      >
        <UploadIcon className="size-5" />
        Import from GPay
      </Link>
    </PageHero>
  );
});

export const HabitsHero = withToday(function HabitsHero({ today }) {
  const habits = useHabits(today).data;
  const water = habits?.find((h) => h.name.toLowerCase() === "water");
  const done = habits?.filter((h) => h.done).length ?? 0;
  const best = Math.max(0, ...(habits ?? []).map((h) => h.streak));
  const stats: HeroStat[] = [
    {
      label: "Water",
      emoji: "💧",
      ring: { value: water?.count ?? 0, max: water?.target ?? 0 },
      value: !habits ? DOTS : water ? `${water.count} / ${water.target}` : "–",
    },
    {
      label: "Done today",
      emoji: "✅",
      ring: { value: done, max: habits?.length ?? 0 },
      value: !habits ? DOTS : `${done} / ${habits.length}`,
    },
    { label: "Best streak", emoji: "🔥", value: !habits ? DOTS : best === 1 ? "1 day" : `${best} days` },
  ];
  return <PageHero title="Water & habits" tone="water" subtitle="Small wins, every day." stats={stats} />;
});

export function SplitHero() {
  const friends = useFriends().data;
  // Net per friend: a friend who joined may owe you and be owed by you at the same time.
  const nets = (friends ?? []).map((f) => Number(f.owes) - Number(f.i_owe ?? 0));
  const owed = nets.filter((n) => n > 0).reduce((sum, n) => sum + n, 0);
  const iOwe = nets.filter((n) => n < 0).reduce((sum, n) => sum - n, 0);
  const owing = nets.filter((n) => n > 0).length;
  const stats: HeroStat[] = [
    { label: "Owed to you", emoji: "💰", value: friends ? formatRupees(owed) : DOTS },
    { label: "Friends who owe", emoji: "👥", value: friends ? `${owing} of ${friends.length}` : DOTS },
    ...(iOwe > 0 ? [{ label: "You owe", emoji: "💸", value: formatRupees(iOwe) }] : []),
  ];
  return (
    <PageHero
      title="Split & share"
      tone="money"
      subtitle="Send a statement on WhatsApp with a UPI pay link."
      stats={stats}
    />
  );
}

export const ReportsHero = withToday(function ReportsHero({ today }) {
  const { year, month } = ym(today);
  const monthly = useMonthlySummary(year, month).data;
  const yearly = useYearlySummary(year).data;
  const stats: HeroStat[] = [
    { label: monthLabel(year, month), emoji: "🗓️", value: monthly ? formatRupees(monthly.total) : DOTS },
    { label: `Year ${year}`, emoji: "📈", value: yearly ? formatRupees(yearly.total) : DOTS },
  ];
  return <PageHero title="Reports" tone="money" subtitle="Where your money goes." stats={stats} />;
});

export const CalendarHero = withToday(function CalendarHero({ today }) {
  const { year, month } = ym(today);
  const data = useCalendar(year, month).data;
  const logged = data?.days.filter((d) => d.protein_logs > 0 || d.expense_count > 0).length ?? 0;
  const met =
    data?.protein_target_g == null
      ? 0
      : data.days.filter((d) => Number(d.protein_g ?? 0) >= data.protein_target_g!).length;
  const stats: HeroStat[] = [
    { label: "Days logged", emoji: "📅", value: data ? logged : DOTS },
    { label: "Goals met", emoji: "🏆", value: data ? met : DOTS },
  ];
  return (
    <PageHero
      title="Calendar"
      eyebrow={monthLabel(year, month)}
      subtitle="Your days at a glance."
      stats={stats}
    />
  );
});

export function SettingsHero() {
  const me = useProfile().data;
  const stats: HeroStat[] = [
    { label: "Weight", emoji: "⚖️", value: !me ? DOTS : me.weight_kg ? `${Number(me.weight_kg)} kg` : "Not set" },
    { label: "Diet", emoji: "🥦", value: me ? DIETS[me.diet_type] : DOTS },
    { label: "Sign", emoji: "✨", value: !me ? DOTS : me.zodiac_sign ? signName(me.zodiac_sign) : "Not set" },
  ];
  return (
    <PageHero
      title="Settings"
      eyebrow={me?.display_name ?? undefined}
      subtitle={me?.email}
      tone="habit"
      stats={stats}
    />
  );
}
