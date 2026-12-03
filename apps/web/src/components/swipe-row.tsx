"use client";

import { useRef, useState } from "react";
import { cx } from "@/components/ui";

/** Distance (px) a finger must drag left to delete. */
const THRESHOLD = 96;

/**
 * Swipe a row left with a finger to delete it (touch only). Vertical scrolling
 * still works, and the row keeps its normal delete button for mouse, keyboard
 * and screen-reader users, so swiping is a shortcut, never the only way.
 */
export function SwipeRow({
  onDelete,
  children,
  className,
}: {
  onDelete: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const axis = useRef<"x" | "y" | null>(null);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);

  function reset() {
    start.current = null;
    axis.current = null;
    setDragging(false);
    setDx(0);
  }

  return (
    <div className={cx("relative overflow-hidden", className)}>
      {/* Revealed behind the row as it slides. */}
      <div
        aria-hidden
        className={cx(
          "absolute inset-y-0 right-0 flex items-center justify-end bg-[#be123c] px-5 text-sm font-bold text-white transition-opacity",
          dx < 0 ? "opacity-100" : "opacity-0",
        )}
        style={{ width: Math.max(0, -dx) }}
      >
        {dx < 0 && (-dx >= THRESHOLD ? "Release" : "Delete")}
      </div>
      <div
        className={cx("relative bg-card [touch-action:pan-y]", dragging ? "" : "transition-transform duration-200")}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
        onPointerDown={(e) => {
          if (e.pointerType !== "touch") return;
          start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
          axis.current = null;
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s || e.pointerId !== s.id) return;
          const mx = e.clientX - s.x;
          const my = e.clientY - s.y;
          if (!axis.current && Math.abs(mx) + Math.abs(my) > 8) {
            axis.current = Math.abs(mx) > Math.abs(my) ? "x" : "y";
          }
          if (axis.current === "x") {
            setDragging(true);
            setDx(Math.min(0, mx));
          }
        }}
        onPointerUp={(e) => {
          const s = start.current;
          if (!s || e.pointerId !== s.id) return;
          const travelled = e.clientX - s.x;
          const isSwipe = axis.current === "x" && -travelled >= THRESHOLD;
          reset();
          if (isSwipe) onDelete();
        }}
        onPointerCancel={reset}
      >
        {children}
      </div>
    </div>
  );
}
