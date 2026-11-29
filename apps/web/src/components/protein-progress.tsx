import Link from "next/link";
import type { Schemas } from "@/lib/api/client";
import { formatGrams } from "@/lib/format";

export function ProteinProgress({ day }: { day: Schemas["ProteinDay"] }) {
  if (day.target_g === null) {
    return (
      <p className="text-sm text-muted-foreground">
        <Link href="/settings" className="font-medium text-primary underline">
          Set your weight
        </Link>{" "}
        to get a daily protein target.
      </p>
    );
  }
  const consumed = Number(day.consumed_g);
  const pct = Math.min(100, Math.round((consumed / day.target_g) * 100));
  const done = Number(day.remaining_g) <= 0;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <p className="text-2xl font-bold">
          {formatGrams(consumed)} of {formatGrams(day.target_g)}
        </p>
        <p className="text-sm text-muted-foreground">
          {done ? "Goal reached 🎉" : `${formatGrams(day.remaining_g ?? 0)} to go`}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Protein"
        aria-valuemin={0}
        aria-valuemax={day.target_g}
        aria-valuenow={Math.round(consumed)}
        className="h-3 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
