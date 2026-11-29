"use client";

import Link from "next/link";
import { ProteinProgress } from "@/components/protein-progress";
import { Card, ErrorMessage } from "@/components/ui";
import { formatMoney, toISODate } from "@/lib/format";
import { useExpenses, useMonthlySummary, useProfile, useProteinDay } from "@/lib/queries";

const linkClass = "text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400";

export function TodayDashboard({ today = toISODate() }: { today?: string }) {
  const [year, month] = today.split("-").map(Number);
  const profile = useProfile();
  const protein = useProteinDay(today);
  const spentToday = useExpenses(today, today);
  const thisMonth = useMonthlySummary(year, month);

  const name = profile.data?.display_name;
  const todayTotal = (spentToday.data ?? []).reduce((sum, e) => sum + Number(e.amount), 0);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{name ? `Hi, ${name}` : "Hi!"}</h1>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Protein today</h2>
          <Link href="/protein" className={linkClass}>
            Log food
          </Link>
        </div>
        {protein.isPending ? (
          <p className="text-sm text-zinc-500">Loading…</p>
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
            <dt className="text-sm text-zinc-500">Today</dt>
            <dd className="text-2xl font-bold">
              {spentToday.isPending ? "…" : formatMoney(todayTotal)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-zinc-500">This month</dt>
            <dd className="text-2xl font-bold">
              {thisMonth.data ? formatMoney(thisMonth.data.total) : "…"}
            </dd>
          </div>
        </dl>
        <ErrorMessage error={spentToday.error ?? thisMonth.error} />
      </Card>
    </div>
  );
}
