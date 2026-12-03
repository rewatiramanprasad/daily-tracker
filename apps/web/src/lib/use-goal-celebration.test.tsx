import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useGoalCelebration } from "./use-goal-celebration";

describe("useGoalCelebration", () => {
  it("fires once when a value crosses its target, not on first load", () => {
    const fire = vi.fn();
    const { rerender } = renderHook(({ v }) => useGoalCelebration(v, 70, fire), {
      initialProps: { v: 75 as number | undefined },
    });
    expect(fire).not.toHaveBeenCalled(); // already met when the page opened
    rerender({ v: 40 });
    rerender({ v: 60 });
    expect(fire).not.toHaveBeenCalled();
    rerender({ v: 72 });
    expect(fire).toHaveBeenCalledOnce();
    rerender({ v: 80 });
    expect(fire).toHaveBeenCalledOnce();
  });

  it("waits for data before tracking", () => {
    const fire = vi.fn();
    const { rerender } = renderHook(({ v }) => useGoalCelebration(v, 70, fire), {
      initialProps: { v: undefined as number | undefined },
    });
    rerender({ v: 72 });
    expect(fire).not.toHaveBeenCalled();
  });
});
