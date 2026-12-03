"use client";

import { useEffect, useState } from "react";
import { cx } from "@/components/ui";

const R = 26;
const C = 2 * Math.PI * R;

/**
 * A circular progress ring. Purely visual (aria-hidden): callers always print
 * the numbers next to it, so the ring never carries meaning alone.
 */
export function ProgressRing({
  value,
  max,
  size = 64,
  className,
  children,
}: {
  value: number;
  max: number;
  size?: number;
  /** Text colour drives the ring colour (stroke uses currentColor). */
  className?: string;
  children?: React.ReactNode;
}) {
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  // Starts empty and fills to `share` after the first paint, so the ring animates in.
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(share));
    return () => cancelAnimationFrame(id);
  }, [share]);
  return (
    <span className={cx("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden className="-rotate-90">
        <circle cx="32" cy="32" r={R} fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="7" />
        <circle
          cx="32"
          cy="32"
          r={R}
          fill="none"
          stroke="currentColor"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${shown * C} ${C}`}
          className="transition-[stroke-dasharray] duration-700 ease-out motion-reduce:transition-none"
        />
      </svg>
      {children && (
        <span className="absolute inset-0 flex items-center justify-center text-lg" aria-hidden>
          {children}
        </span>
      )}
    </span>
  );
}
