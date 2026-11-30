import { cx } from "@/components/ui";
import type { Schemas } from "@/lib/api/client";
import { formatMoney } from "@/lib/format";

const STATE = {
  ok: { label: "On track", text: "text-success", bar: "bg-success", badge: "bg-primary-soft text-primary-soft-foreground" },
  near: { label: "Near limit", text: "text-warning", bar: "bg-warning", badge: "bg-warning-soft text-warning-soft-foreground" },
  over: { label: "Over", text: "text-danger", bar: "bg-danger", badge: "bg-danger-soft text-danger-soft-foreground" },
} as const;

type State = keyof typeof STATE;

/** Monthly budgets with a bar each. The status is always written out, never colour alone. */
export function BudgetList({ budgets }: { budgets: Schemas["BudgetStatus"][] }) {
  return (
    <ul aria-label="Budgets" className="flex flex-col gap-4">
      {budgets.map((b) => {
        const state = (b.status in STATE ? b.status : "ok") as State;
        const s = STATE[state];
        const remaining = Number(b.remaining);
        const badge = state === "over" ? `Over by ${formatMoney(-remaining)}` : s.label;
        return (
          <li key={b.category_id} data-status={state} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="font-medium">{b.name}</span>
              <span className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", s.badge)}>
                {state === "over" && <span aria-hidden>⚠ </span>}
                {badge}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`${b.name} budget used`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={b.percent}
              className="h-2 overflow-hidden rounded-full bg-muted"
            >
              <div className={cx("h-full rounded-full", s.bar)} style={{ width: `${b.percent}%` }} />
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>
                {formatMoney(b.spent)} of {formatMoney(b.limit)}
              </span>
              {remaining >= 0 && <span className={s.text}>{formatMoney(remaining)} left</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
