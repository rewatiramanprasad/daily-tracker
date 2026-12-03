"use client";

import { useEffect, useRef } from "react";
import type { Schemas } from "@/lib/api/client";
import { useCelebrate } from "@/components/toast";

/**
 * Calls `fire` once when `value` goes from below `target` to at/above it.
 * Never on first load (a goal already met when the page opens isn't news).
 */
export function useGoalCelebration(
  value: number | undefined,
  target: number | null | undefined,
  fire: () => void,
) {
  const previous = useRef<number | undefined>(undefined);
  const fireRef = useRef(fire);
  useEffect(() => {
    fireRef.current = fire;
  });
  useEffect(() => {
    if (value === undefined) return;
    const before = previous.current;
    previous.current = value;
    if (before !== undefined && target && before < target && value >= target)
      fireRef.current();
  }, [value, target]);
}

const MILESTONES = new Set([3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365]);

/** Cheers when a tap completes a habit for today, plus streak milestones. */
export function useHabitCheer() {
  const celebrate = useCelebrate();
  return (habit: Schemas["HabitDay"], count: number) => {
    const reached = count >= habit.target && habit.count < habit.target;
    if (!reached) return;
    const goal =
      habit.target > 1 ? `${habit.name} goal reached!` : `${habit.name} done!`;
    // Before today counts, `streak` runs up to yesterday; today adds one.
    const streak = habit.streak + 1;
    const message = MILESTONES.has(streak)
      ? `${goal} 🔥 ${streak}-day streak!`
      : goal;
    celebrate(message, habit.emoji ?? "🎉");
  };
}
