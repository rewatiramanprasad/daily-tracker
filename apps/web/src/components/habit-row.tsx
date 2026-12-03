"use client";

import type { Schemas } from "@/lib/api/client";
import { cx } from "@/components/ui";

const roundButton =
  "flex size-11 shrink-0 items-center justify-center rounded-full border border-border text-xl font-semibold hover:bg-muted disabled:opacity-40";

/** One habit for one day: progress, a control to log it, and the streak. */
export function HabitRow({
  habit,
  onCount,
  onDelete,
}: {
  habit: Schemas["HabitDay"];
  onCount: (count: number) => void;
  onDelete?: () => void;
}) {
  const label = `${habit.emoji ? `${habit.emoji} ` : ""}${habit.name}`;
  const counted = habit.target > 1;
  const isWater = habit.name.toLowerCase() === "water";
  const percent = Math.min(100, Math.round((habit.count / habit.target) * 100));

  return (
    <div role="group" aria-label={habit.name} className="flex flex-col gap-2 py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{label}</p>
          {/* Each part stays on one line; wrapping happens only between parts. */}
          <p className="flex flex-wrap gap-x-1.5 text-sm text-muted-foreground">
            <span className="whitespace-nowrap">
              {counted
                ? `${habit.count} / ${habit.target}${habit.unit ? ` ${habit.unit}` : ""}`
                : habit.done
                  ? "Done today ✓"
                  : "Not yet today"}
            </span>
            <span aria-hidden>·</span>
            {habit.streak > 0 ? (
              <span className="font-semibold whitespace-nowrap text-habit">
                <span aria-hidden>🔥 </span>
                {habit.streak}-day streak
              </span>
            ) : (
              <span className="whitespace-nowrap">No streak yet</span>
            )}
            {habit.best_streak > 1 && (
              <>
                <span aria-hidden>·</span>
                <span className="whitespace-nowrap">best {habit.best_streak}</span>
              </>
            )}
          </p>
        </div>

        {counted ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={`Remove one ${habit.name}`}
              disabled={habit.count === 0}
              onClick={() => onCount(habit.count - 1)}
              className={roundButton}
            >
              −
            </button>
            <button
              type="button"
              aria-label={`Add one ${habit.name}`}
              onClick={() => onCount(habit.count + 1)}
              className={cx(roundButton, "border-primary bg-primary text-primary-foreground hover:bg-primary/90")}
            >
              +
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-label={`Mark ${habit.name} done`}
            aria-pressed={habit.done}
            onClick={() => onCount(habit.done ? 0 : 1)}
            className={cx(
              "flex min-h-11 items-center gap-1 rounded-full border px-4 text-sm font-medium",
              habit.done
                ? "border-success text-success"
                : "border-border hover:bg-muted",
            )}
          >
            {habit.done ? "Done ✓" : "Done?"}
          </button>
        )}

        {onDelete && (
          <button
            type="button"
            aria-label={`Delete ${habit.name}`}
            onClick={onDelete}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-danger-soft hover:text-danger"
          >
            ✕
          </button>
        )}
      </div>

      {counted && (
        <div
          className="h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label={`${habit.name} progress`}
          aria-valuemin={0}
          aria-valuemax={habit.target}
          aria-valuenow={Math.min(habit.count, habit.target)}
        >
          <div
            className={cx(
              "h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none",
              habit.done ? "bg-success" : isWater ? "bg-water" : "bg-primary",
            )}
            style={{ width: `${percent}%` }}
          />
        </div>
      )}
    </div>
  );
}
