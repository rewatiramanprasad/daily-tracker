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
  const left = Math.max(0, Number(day.remaining_g ?? 0));
  const pct = Math.min(100, Math.round((consumed / day.target_g) * 100));
  const done = left <= 0;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <p className="font-display text-2xl font-extrabold">
          {formatGrams(consumed)} of {formatGrams(day.target_g)}
        </p>
        <p className="text-sm text-muted-foreground">
          {done ? "Goal reached ✓" : `${formatGrams(left)} to go`}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Protein"
        aria-valuemin={0}
        aria-valuemax={day.target_g}
        aria-valuenow={Math.min(day.target_g, Math.round(consumed))}
        className="h-3 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${pct}%` }} />
      </div>
      {/* The arithmetic spelled out, so the numbers don't depend on reading the bar. */}
      <ul aria-label="Protein maths" className="grid grid-cols-3 gap-2 text-center">
        <MathItem label="Target" value={formatGrams(day.target_g)} />
        <MathItem op="−" label="Eaten" value={formatGrams(consumed)} />
        <MathItem op="=" label="Left" value={formatGrams(left)} strong />
      </ul>
    </div>
  );
}

function MathItem({
  op,
  label,
  value,
  strong,
}: {
  op?: string;
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <li className="relative rounded-lg bg-muted px-2 py-1.5">
      {op && (
        <span className="absolute top-1/2 -left-[14px] z-10 flex size-5 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-xs font-bold text-foreground">
          {op}
        </span>
      )}
      <span className="block text-xs text-muted-foreground">{label}</span>
      <span className={strong ? "font-bold text-primary" : "font-semibold"}>{value}</span>
    </li>
  );
}
