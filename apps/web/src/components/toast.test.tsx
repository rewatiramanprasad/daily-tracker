import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useUndo } from "./toast";

function Deleter({ log }: { log: string[] }) {
  const undo = useUndo();
  return (
    <button
      onClick={() =>
        undo({
          message: "Expense deleted",
          hide: () => log.push("hide"),
          restore: () => log.push("restore"),
          commit: () => log.push("commit"),
        })
      }
    >
      delete
    </button>
  );
}

describe("useUndo", () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  function setup(log: string[]) {
    render(
      <ToastProvider undoMs={5000}>
        <Deleter log={log} />
      </ToastProvider>,
    );
    return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  }

  it("hides at once, then really deletes after 5 seconds", async () => {
    const log: string[] = [];
    const user = setup(log);
    await user.click(screen.getByText("delete"));
    expect(log).toEqual(["hide"]);
    expect(screen.getByText("Expense deleted").closest("[aria-live=polite]")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(5000));
    expect(log).toEqual(["hide", "commit"]);
    expect(screen.queryByText("Expense deleted")).not.toBeInTheDocument();
  });

  it("Undo brings it back and nothing is deleted", async () => {
    const log: string[] = [];
    const user = setup(log);
    await user.click(screen.getByText("delete"));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    act(() => vi.advanceTimersByTime(6000));
    expect(log).toEqual(["hide", "restore"]);
  });

  it("a second delete finishes the first one straight away", async () => {
    const log: string[] = [];
    const user = setup(log);
    await user.click(screen.getByText("delete"));
    await user.click(screen.getByText("delete"));
    expect(log).toEqual(["hide", "commit", "hide"]);
  });
});
