import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SwipeRow } from "./swipe-row";

function swipe(el: Element, dx: number, dy = 0) {
  fireEvent.pointerDown(el, { pointerId: 1, pointerType: "touch", clientX: 300, clientY: 100 });
  fireEvent.pointerMove(el, { pointerId: 1, pointerType: "touch", clientX: 300 + dx / 2, clientY: 100 + dy / 2 });
  fireEvent.pointerMove(el, { pointerId: 1, pointerType: "touch", clientX: 300 + dx, clientY: 100 + dy });
  fireEvent.pointerUp(el, { pointerId: 1, pointerType: "touch", clientX: 300 + dx, clientY: 100 + dy });
}

describe("SwipeRow", () => {
  it("deletes when swiped far enough to the left", () => {
    const onDelete = vi.fn();
    render(<SwipeRow onDelete={onDelete}>Lunch ₹150</SwipeRow>);
    swipe(screen.getByText("Lunch ₹150"), -140);
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it("snaps back on a short swipe, a right swipe or a vertical scroll", () => {
    const onDelete = vi.fn();
    render(<SwipeRow onDelete={onDelete}>Lunch ₹150</SwipeRow>);
    const row = screen.getByText("Lunch ₹150");
    swipe(row, -40);
    swipe(row, 160);
    swipe(row, -30, 200);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("ignores mouse drags (mouse users have the delete button)", () => {
    const onDelete = vi.fn();
    render(<SwipeRow onDelete={onDelete}>Lunch ₹150</SwipeRow>);
    const row = screen.getByText("Lunch ₹150");
    fireEvent.pointerDown(row, { pointerId: 1, pointerType: "mouse", clientX: 300, clientY: 100 });
    fireEvent.pointerMove(row, { pointerId: 1, pointerType: "mouse", clientX: 100, clientY: 100 });
    fireEvent.pointerUp(row, { pointerId: 1, pointerType: "mouse", clientX: 100, clientY: 100 });
    expect(onDelete).not.toHaveBeenCalled();
  });
});
