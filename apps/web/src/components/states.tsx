import Link from "next/link";
import { cx } from "@/components/ui";

/**
 * Grey placeholder shapes while data loads. Screen readers hear "Loading…"
 * once; the shapes themselves are hidden.
 */
export function Skeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div role="status" className={cx("flex flex-col gap-3", className)}>
      <span className="sr-only">Loading…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} data-skeleton-row aria-hidden="true" className="flex items-center gap-3">
          <span className="size-10 shrink-0 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
          <span className="flex flex-1 flex-col gap-2">
            <span
              className="h-3 animate-pulse rounded-full bg-muted motion-reduce:animate-none"
              style={{ width: `${70 - i * 12}%` }}
            />
            <span className="h-2.5 w-1/3 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
          </span>
        </div>
      ))}
    </div>
  );
}

type Action = { label: string; href: string } | { label: string; onClick: () => void };

/** A friendly empty list: big emoji, a title, a hint and one next step. */
export function EmptyState({
  emoji,
  title,
  children,
  action,
}: {
  emoji: string;
  title: string;
  children?: React.ReactNode;
  action?: Action;
}) {
  const button =
    "mt-1 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 active:scale-[0.98]";
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
      <span
        aria-hidden="true"
        className="mb-1 flex size-16 items-center justify-center rounded-full bg-muted text-3xl"
      >
        {emoji}
      </span>
      <h3 className="font-display font-bold">{title}</h3>
      {children && <p className="max-w-xs text-sm text-muted-foreground">{children}</p>}
      {action &&
        ("href" in action ? (
          <Link href={action.href} className={button}>
            {action.label}
          </Link>
        ) : (
          <button type="button" onClick={action.onClick} className={button}>
            {action.label}
          </button>
        ))}
    </div>
  );
}
