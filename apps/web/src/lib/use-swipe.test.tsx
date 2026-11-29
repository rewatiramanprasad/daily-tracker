import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSwipe } from "./use-swipe";

function Area({ onLeft, onRight }: { onLeft: () => void; onRight: () => void }) {
  const handlers = useSwipe({ onSwipeLeft: onLeft, onSwipeRight: onRight });
  return <div data-testid="area" {...handlers} />;
}

function swipe(el: HTMLElement, from: [number, number], to: [number, number]) {
  fireEvent.touchStart(el, { touches: [{ clientX: from[0], clientY: from[1] }] });
  fireEvent.touchEnd(el, { changedTouches: [{ clientX: to[0], clientY: to[1] }] });
}

function setup() {
  const onLeft = vi.fn();
  const onRight = vi.fn();
  render(<Area onLeft={onLeft} onRight={onRight} />);
  return { el: screen.getByTestId("area"), onLeft, onRight };
}

describe("useSwipe", () => {
  it("detects a swipe left (finger moves right to left)", () => {
    const { el, onLeft, onRight } = setup();
    swipe(el, [300, 100], [150, 110]);
    expect(onLeft).toHaveBeenCalledOnce();
    expect(onRight).not.toHaveBeenCalled();
  });

  it("detects a swipe right", () => {
    const { el, onRight } = setup();
    swipe(el, [100, 100], [250, 95]);
    expect(onRight).toHaveBeenCalledOnce();
  });

  it("ignores short movements, like a tap", () => {
    const { el, onLeft, onRight } = setup();
    swipe(el, [100, 100], [130, 100]);
    expect(onLeft).not.toHaveBeenCalled();
    expect(onRight).not.toHaveBeenCalled();
  });

  it("ignores mostly vertical movement, so scrolling still works", () => {
    const { el, onLeft, onRight } = setup();
    swipe(el, [200, 100], [120, 300]);
    expect(onLeft).not.toHaveBeenCalled();
    expect(onRight).not.toHaveBeenCalled();
  });
});
