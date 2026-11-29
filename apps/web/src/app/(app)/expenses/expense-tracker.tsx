"use client";

import { useMemo, useState } from "react";
import { Button, Card, ErrorMessage, Field, SelectField } from "@/components/ui";
import type { Schemas } from "@/lib/api/client";
import { formatMoney, monthLabel, monthRange } from "@/lib/format";
import { PAYMENT_MODES } from "@/lib/labels";
import {
  categoryLabels,
  useAddExpense,
  useCategories,
  useDeleteExpense,
  useExpenses,
} from "@/lib/queries";
import { useToday } from "@/lib/use-today";

/** Waits for the browser's date (see useToday), then renders the page. */
export function ExpenseTracker({ today: override }: { today?: string }) {
  const today = useToday(override);
  if (!today) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return <Tracker today={today} />;
}

function Tracker({ today }: { today: string }) {
  const [thisYear, thisMonth] = today.split("-").map(Number);
  const [{ year, month }, setYm] = useState({ year: thisYear, month: thisMonth });
  const { from, to } = monthRange(year, month);
  const isCurrentMonth = year === thisYear && month === thisMonth;

  const categories = useCategories();
  const expenses = useExpenses(from, to);
  const remove = useDeleteExpense();
  const labels = useMemo(() => categoryLabels(categories.data ?? []), [categories.data]);
  const total = (expenses.data ?? []).reduce((sum, e) => sum + Number(e.amount), 0);

  function shift(delta: number) {
    const d = new Date(year, month - 1 + delta, 1);
    setYm({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }

  return (
    <div className="flex flex-col gap-6">
      <AddExpenseForm today={today} categories={categories.data ?? []} />

      <Card>
        <div className="mb-4 flex items-center justify-between gap-2">
          <Button variant="ghost" aria-label="Previous month" onClick={() => shift(-1)}>
            ←
          </Button>
          <div className="text-center">
            <h2 className="font-semibold">{monthLabel(year, month)}</h2>
            <p className="text-sm text-muted-foreground">{formatMoney(total)}</p>
          </div>
          <Button
            variant="ghost"
            aria-label="Next month"
            disabled={isCurrentMonth}
            onClick={() => shift(1)}
          >
            →
          </Button>
        </div>

        {expenses.isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : expenses.isError ? (
          <ErrorMessage error={expenses.error} />
        ) : expenses.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">No expenses this month.</p>
        ) : (
          <ul aria-label="Expenses" className="flex flex-col divide-y divide-border">
            {expenses.data.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-4 py-2 text-sm">
                <div>
                  <p className="font-medium">{labels.get(e.category_id) ?? "Unknown category"}</p>
                  <p className="text-muted-foreground">
                    {e.spent_on} · {PAYMENT_MODES[e.payment_mode]}
                    {e.note ? ` · ${e.note}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-medium">{formatMoney(e.amount)}</span>
                  <Button
                    variant="danger"
                    aria-label={`Delete ${formatMoney(e.amount)} expense`}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(e.id)}
                  >
                    ✕
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <ErrorMessage error={remove.error} />
      </Card>
    </div>
  );
}

function AddExpenseForm({
  today,
  categories,
}: {
  today: string;
  categories: Schemas["CategoryOut"][];
}) {
  const add = useAddExpense();
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [spentOn, setSpentOn] = useState(today);
  const [mode, setMode] = useState<Schemas["PaymentMode"]>("upi");
  const [note, setNote] = useState("");

  const selected = categoryId || categories[0]?.children?.[0]?.id || categories[0]?.id || "";

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    add.mutate(
      {
        category_id: selected,
        amount,
        spent_on: spentOn,
        payment_mode: mode,
        note: note.trim() || null,
      },
      {
        onSuccess: () => {
          setAmount("");
          setNote("");
        },
      },
    );
  }

  return (
    <Card>
      <h2 className="mb-3 font-semibold">Add expense</h2>
      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label="Category"
          value={selected}
          onChange={(e) => setCategoryId(e.target.value)}
          disabled={!categories.length}
        >
          {categories.map((top) => (
            <optgroup key={top.id} label={top.name}>
              {(top.children ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value={top.id}>Other {top.name.toLowerCase()}</option>
            </optgroup>
          ))}
        </SelectField>
        <Field
          label="Amount (₹)"
          type="number"
          inputMode="decimal"
          min="0.01"
          step="0.01"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <Field
          label="Date"
          type="date"
          required
          max={today}
          value={spentOn}
          onChange={(e) => setSpentOn(e.target.value)}
        />
        <SelectField
          label="Paid by"
          value={mode}
          onChange={(e) => setMode(e.target.value as Schemas["PaymentMode"])}
        >
          {Object.entries(PAYMENT_MODES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <div className="sm:col-span-2">
          <Field
            label="Note (optional)"
            maxLength={255}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <ErrorMessage error={add.error} />
        <div className="sm:col-span-2">
          <Button type="submit" disabled={!selected || add.isPending}>
            Add expense
          </Button>
        </div>
      </form>
    </Card>
  );
}
