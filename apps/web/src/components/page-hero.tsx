import { ProgressRing } from "@/components/progress-ring";
import { cx } from "@/components/ui";

/** Full class names, so Tailwind can see them. */
const GRADIENT = {
  primary: "from-hero-from to-hero-to shadow-hero-from/20",
  water: "from-hero-water-from to-hero-water-to shadow-hero-water-from/20",
  money: "from-hero-money-from to-hero-money-to shadow-hero-money-from/20",
  habit: "from-hero-habit-from to-hero-habit-to shadow-hero-habit-from/20",
} as const;

export type HeroTone = keyof typeof GRADIENT;

export type HeroStat = {
  label: string;
  value: React.ReactNode;
  /** Draws a ring around the emoji; leave out for a plain tile. */
  ring?: { value: number; max: number };
  emoji?: string;
};

/**
 * The gradient header every app page opens with: a title, a line of context,
 * and up to three glass tiles with the page's key numbers.
 */
export function PageHero({
  title,
  eyebrow,
  subtitle,
  tone = "primary",
  stats,
  statsLabel,
  children,
}: {
  /** Name for the stats list; defaults to "<title> at a glance". */
  statsLabel?: string;
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  subtitle?: React.ReactNode;
  tone?: HeroTone;
  stats?: HeroStat[];
  children?: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby="page-hero-title"
      className={cx(
        "relative animate-rise overflow-hidden rounded-3xl bg-linear-to-br p-5 text-hero-foreground shadow-lg motion-reduce:animate-none sm:p-6",
        GRADIENT[tone],
      )}
    >
      {/* Soft light blobs for depth; decorative only. */}
      <span aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-white/10 blur-2xl" />
      <span aria-hidden className="pointer-events-none absolute -bottom-20 -left-10 size-44 rounded-full bg-white/10 blur-2xl" />

      {eyebrow && <p className="relative text-sm font-medium opacity-90">{eyebrow}</p>}
      <h1 id="page-hero-title" className="relative text-2xl font-extrabold sm:text-3xl">
        {title}
      </h1>
      {subtitle && <p className="relative mt-1 text-sm opacity-90">{subtitle}</p>}

      {stats && stats.length > 0 && (
        <ul
          aria-label={statsLabel ?? `${typeof title === "string" ? title : "Page"} at a glance`}
          className={cx(
            "relative mt-5 grid gap-2 text-center",
            stats.length === 1 ? "grid-cols-1" : stats.length === 2 ? "grid-cols-2" : "grid-cols-3",
          )}
        >
          {stats.map((s) => (
            <li
              key={s.label}
              className="flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl bg-white/10 px-1 py-3 ring-1 ring-white/15 backdrop-blur-sm"
            >
              {s.ring ? (
                <ProgressRing value={s.ring.value} max={s.ring.max}>
                  {s.emoji}
                </ProgressRing>
              ) : (
                s.emoji && (
                  <span aria-hidden className="text-2xl">
                    {s.emoji}
                  </span>
                )
              )}
              <span className="max-w-full truncate px-1 font-display text-sm font-bold whitespace-nowrap sm:text-base">
                {s.value}
              </span>
              <span className="text-xs opacity-90">{s.label}</span>
            </li>
          ))}
        </ul>
      )}

      {children && <div className="relative mt-5">{children}</div>}
    </section>
  );
}
