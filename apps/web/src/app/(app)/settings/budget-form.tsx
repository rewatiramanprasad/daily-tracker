"use client";

import { useState } from "react";
import { Button, ErrorMessage, Field } from "@/components/ui";
import { Skeleton } from "@/components/states";
import type { Schemas } from "@/lib/api/client";
import { useBudgets, useCategories, useSetBudget } from "@/lib/queries";

export function BudgetForm() {
  const categories = useCategories();
  const budgets = useBudgets();
  if (categories.isPending || budgets.isPending) {
    return <Skeleton />;
  }
  if (categories.isError || budgets.isError) {
    return <ErrorMessage error={categories.error ?? budgets.error} />;
  }
  return <BudgetFields categories={categories.data} budgets={budgets.data} />;
}

/** Strip trailing zeros so "6000.00" shows as 6000 and compares equal to what was typed. */
const normalise = (v: string) => (v.trim() === "" ? "" : String(Number(v)));

function BudgetFields({
  categories,
  budgets,
}: {
  categories: Schemas["CategoryOut"][];
  budgets: Schemas["BudgetOut"][];
}) {
  const setBudget = useSetBudget();
  const saved = Object.fromEntries(budgets.map((b) => [b.category_id, normalise(b.amount)]));
  const [values, setValues] = useState<Record<string, string>>(saved);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);
    const changes = categories.filter(
      (c) => normalise(values[c.id] ?? "") !== (saved[c.id] ?? ""),
    );
    if (changes.length === 0) return setMessage("No changes to save");
    setPending(true);
    try {
      await Promise.all(
        changes.map((c) => {
          const v = (values[c.id] ?? "").trim();
          return setBudget.mutateAsync({ categoryId: c.id, amount: v === "" ? null : v });
        }),
      );
      setMessage("Budgets saved");
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-md flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        A monthly limit for each category. Leave a box empty for no limit. You&apos;ll see{" "}
        <strong>Near limit</strong> from 80% and <strong>Over</strong> past 100%.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {categories.map((c) => (
          <Field
            key={c.id}
            label={`${c.name} (₹ per month)`}
            type="number"
            inputMode="decimal"
            min="1"
            step="0.01"
            placeholder="No limit"
            value={values[c.id] ?? ""}
            onChange={(e) => setValues((v) => ({ ...v, [c.id]: e.target.value }))}
          />
        ))}
      </div>
      <ErrorMessage error={error} />
      {message && (
        <p role="status" className="text-sm text-success">
          {message}
        </p>
      )}
      <div>
        <Button type="submit" disabled={pending}>
          Save budgets
        </Button>
      </div>
    </form>
  );
}
