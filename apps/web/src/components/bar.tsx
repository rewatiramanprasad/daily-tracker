/** Horizontal bar showing `value` as a share of `max`. Decorative: the number is shown as text. */
export function Bar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div aria-hidden className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
      <div
        className="h-full rounded-full bg-emerald-600"
        style={{ width: value > 0 ? `${pct}%` : 0 }}
      />
    </div>
  );
}
