"use client";

import { useState } from "react";
import { ProteinProgress } from "@/components/protein-progress";
import { Button, Card, ErrorMessage, Field, SelectField } from "@/components/ui";
import type { Schemas } from "@/lib/api/client";
import { formatGrams } from "@/lib/format";
import { MEALS } from "@/lib/labels";
import {
  useDeleteFoodLog,
  useFoods,
  useLogFood,
  useProfile,
  useProteinDay,
} from "@/lib/queries";
import { useToday } from "@/lib/use-today";

/** Waits for the browser's date (see useToday), then renders the page. */
export function ProteinTracker({ date: override }: { date?: string }) {
  const date = useToday(override);
  if (!date) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return <Tracker date={date} />;
}

function Tracker({ date }: { date: string }) {
  const day = useProteinDay(date);
  const remove = useDeleteFoodLog(date);

  if (day.isPending) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (day.isError) return <ErrorMessage error={day.error} />;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <ProteinProgress day={day.data} />
      </Card>

      <LogFoodForm date={date} />

      {day.data.suggestions.length > 0 && (
        <Card>
          <h2 className="mb-3 font-semibold">Suggestions for the rest of today</h2>
          <ul aria-label="Suggestions" className="flex flex-col gap-2">
            {day.data.suggestions.map((s) => (
              <li key={s.food.id} className="flex justify-between gap-4 text-sm">
                <span>
                  {s.food.name}{" "}
                  <span className="text-muted-foreground">
                    {s.servings} × {s.food.serving_label}
                  </span>
                </span>
                <span className="font-medium">{formatGrams(s.protein_g)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-semibold">Eaten today</h2>
        {day.data.logs.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing logged yet.</p>
        ) : (
          <ul aria-label="Eaten today" className="flex flex-col divide-y divide-border">
            {day.data.logs.map((log) => (
              <li key={log.id} className="flex items-center justify-between gap-4 py-2 text-sm">
                <div>
                  <p className="font-medium">{log.food_name}</p>
                  <p className="text-muted-foreground">
                    {MEALS[log.meal]} · {log.quantity_g} g
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-medium">{formatGrams(log.protein_g)}</span>
                  <Button
                    variant="danger"
                    aria-label={`Remove ${log.food_name}`}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(log.id)}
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

function LogFoodForm({ date }: { date: string }) {
  const profile = useProfile();
  const foods = useFoods(profile.data?.diet_type);
  const log = useLogFood();
  const [foodId, setFoodId] = useState("");
  const [servings, setServings] = useState("1");
  const [meal, setMeal] = useState<Schemas["Meal"]>("breakfast");

  const list = foods.data ?? [];
  const selected = list.find((f) => String(f.id) === foodId) ?? list[0];

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    log.mutate(
      {
        food_id: selected.id,
        quantity_g: Math.round(Number(servings) * selected.serving_g),
        meal,
        logged_on: date,
      },
      { onSuccess: () => setServings("1") },
    );
  }

  return (
    <Card>
      <h2 className="mb-3 font-semibold">Log food</h2>
      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
        <SelectField
          label="Food"
          value={selected ? String(selected.id) : ""}
          onChange={(e) => setFoodId(e.target.value)}
          disabled={!list.length}
        >
          {list.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} ({f.serving_label})
            </option>
          ))}
        </SelectField>
        <Field
          label="Servings"
          type="number"
          inputMode="decimal"
          min={0.5}
          step={0.5}
          required
          value={servings}
          onChange={(e) => setServings(e.target.value)}
        />
        <SelectField
          label="Meal"
          value={meal}
          onChange={(e) => setMeal(e.target.value as Schemas["Meal"])}
        >
          {Object.entries(MEALS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <Button type="submit" disabled={!selected || log.isPending}>
          Add
        </Button>
      </form>
      <div className="mt-3">
        <ErrorMessage error={log.error ?? foods.error} />
      </div>
    </Card>
  );
}
