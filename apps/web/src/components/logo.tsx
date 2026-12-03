const GREEN = "#047857";
const WHITE = "#ffffff";

/**
 * App mark: a tile with a ¾-filled progress ring and a tick,
 * i.e. "today's goals, nearly done". Same drawing as src/app/icon.svg.
 *
 * tone="light" (white tile, green marks) is for coloured backgrounds such as
 * the gradient headers, where the green tile would blend in. At 20 px and
 * below the faint ring track is dropped and strokes are thickened so the
 * mark stays crisp instead of blurring.
 */
export function Logo({
  size = 32,
  decorative = false,
  tone = "brand",
  className,
}: {
  size?: number;
  /** Set when the name "Daily Tracker" is already written next to the logo. */
  decorative?: boolean;
  tone?: "brand" | "light";
  className?: string;
}) {
  const tile = tone === "light" ? WHITE : GREEN;
  const mark = tone === "light" ? GREEN : WHITE;
  const tiny = size <= 20;
  const ring = tiny ? 8 : 6;
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      {...(decorative
        ? { "aria-hidden": true }
        : { role: "img", "aria-label": "Daily Tracker" })}
    >
      <rect width="64" height="64" rx="15" fill={tile} />
      {!tiny && (
        <circle cx="32" cy="32" r="19" fill="none" stroke={mark} strokeOpacity="0.28" strokeWidth={ring} />
      )}
      <circle
        cx="32"
        cy="32"
        r="19"
        fill="none"
        stroke={mark}
        strokeWidth={ring}
        strokeLinecap="round"
        strokeDasharray="89.5 119.4"
        transform="rotate(-90 32 32)"
      />
      <path
        d="M24 32.5l5.5 5.5L41 26.5"
        fill="none"
        stroke={mark}
        strokeWidth={tiny ? 7.5 : 5.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
