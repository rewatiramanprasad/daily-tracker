/**
 * App mark: an emerald tile with a ¾-filled progress ring and a tick,
 * i.e. "today's goals, nearly done". Same drawing as src/app/icon.svg.
 */
export function Logo({
  size = 32,
  decorative = false,
  className,
}: {
  size?: number;
  /** Set when the name "Daily Tracker" is already written next to the logo. */
  decorative?: boolean;
  className?: string;
}) {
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
      <rect width="64" height="64" rx="15" fill="#047857" />
      <circle cx="32" cy="32" r="19" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="6" />
      <circle
        cx="32"
        cy="32"
        r="19"
        fill="none"
        stroke="#fff"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray="89.5 119.4"
        transform="rotate(-90 32 32)"
      />
      <path
        d="M24 32.5l5.5 5.5L41 26.5"
        fill="none"
        stroke="#fff"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
