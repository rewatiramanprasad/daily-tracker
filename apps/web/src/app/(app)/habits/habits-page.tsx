"use client";

import { useState } from "react";
import { HabitRow } from "@/components/habit-row";
import { HabitIcon, PlusIcon } from "@/components/icons";
import { Button, Card, CardHeader, ErrorMessage, Field } from "@/components/ui";
import { EmptyState, Skeleton } from "@/components/states";
import { SwipeRow } from "@/components/swipe-row";
import type { Schemas } from "@/lib/api/client";
import {
  useCreateHabit,
  useHabits,
  useRemoveHabit,
  useSetHabitCount,
} from "@/lib/queries";
import { useHabitCheer } from "@/lib/use-goal-celebration";
import { useToday } from "@/lib/use-today";

/** One-tap starters. Water is the reason this page exists. */
const STARTERS: Schemas["HabitIn"][] = [
  { name: "Water", emoji: "💧", target: 8, unit: "glasses" },
  { name: "Walk", emoji: "🚶", target: 1, unit: null },
  { name: "Gym", emoji: "🏋️", target: 1, unit: null },
  { name: "Read", emoji: "📖", target: 1, unit: null },
  { name: "Meditate", emoji: "🧘", target: 1, unit: null },
];

/** Waits for the browser's date (see useToday), then renders the page. */
export function HabitsPage({ today: override }: { today?: string }) {
  const today = useToday(override);
  if (!today) return <Skeleton />;
  return <Habits today={today} />;
}

function Habits({ today }: { today: string }) {
  const habits = useHabits(today);
  const setCount = useSetHabitCount(today);
  const remove = useRemoveHabit();
  const cheer = useHabitCheer();
  const create = useCreateHabit();

  if (habits.isPending) return <Skeleton />;
  if (habits.isError) return <ErrorMessage error={habits.error} />;

  const have = new Set(habits.data.map((h) => h.name.toLowerCase()));
  const starters = STARTERS.filter((s) => !have.has(s.name.toLowerCase()));

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader
          title="Today"
          icon={<HabitIcon />}
          tone="habit"
          className="mb-1"
        />
        {habits.data.length === 0 ? (
          <EmptyState emoji="💧" title="No habits yet">
            Start with water below, or add your own.
          </EmptyState>
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {habits.data.map((h) => (
              <SwipeRow key={h.id} onDelete={() => remove(h)}>
                <HabitRow
                  habit={h}
                  onCount={(count) => {
                    setCount.mutate({ habitId: h.id, count });
                    cheer(h, count);
                  }}
                  onDelete={() => remove(h)}
                />
              </SwipeRow>
            ))}
          </div>
        )}
        <ErrorMessage error={setCount.error} />
      </Card>

      {starters.length > 0 && (
        <Card>
          <CardHeader title="Quick start" icon="⚡" tone="water" />
          <ul className="flex flex-wrap gap-2">
            {starters.map((s) => (
              <li key={s.name}>
                <button
                  type="button"
                  disabled={create.isPending}
                  onClick={() => create.mutate(s)}
                  className="flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-muted px-3 text-sm font-medium hover:border-primary disabled:opacity-50"
                >
                  <span aria-hidden>{s.emoji}</span>
                  {s.name}
                  {s.target > 1 && ` · ${s.target} ${s.unit}`}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <AddHabitForm />
    </div>
  );
}

function AddHabitForm() {
  const create = useCreateHabit();
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [target, setTarget] = useState("1");
  const [unit, setUnit] = useState("");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    create.mutate(
      {
        name: name.trim(),
        emoji: emoji.trim() || null,
        target: Number(target),
        unit: Number(target) > 1 ? unit.trim() || null : null,
      },
      {
        onSuccess: () => {
          setName("");
          setEmoji("");
          setTarget("1");
          setUnit("");
        },
      },
    );
  }

  return (
    <Card>
      <CardHeader title="Add a habit" icon={<PlusIcon />} tone="habit" />
      <form
        onSubmit={onSubmit}
        className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_1.5fr]"
      >
        <Field
          label="Habit"
          required
          maxLength={40}
          placeholder="Skincare"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Field
          label="Emoji (optional)"
          maxLength={16}
          placeholder="✨"
          value={emoji}
          onChange={(e) => setEmoji(e.target.value)}
        />
        <Field
          label="Times a day"
          type="number"
          inputMode="numeric"
          min={1}
          max={50}
          required
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        />
        <Field
          label="Unit (optional)"
          maxLength={20}
          placeholder="glasses"
          disabled={Number(target) <= 1}
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
        />
        <ErrorMessage error={create.error} />
        <div className="sm:col-span-4">
          <Button type="submit" disabled={create.isPending}>
            Add habit
          </Button>
        </div>
      </form>
    </Card>
  );
}
