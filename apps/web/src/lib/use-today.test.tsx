import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useToday } from "./use-today";

function Show({ override }: { override?: string }) {
  const today = useToday(override);
  return <p>{today ?? "unknown"}</p>;
}

afterEach(() => vi.useRealTimers());

describe("useToday", () => {
  it("is unknown during server rendering, so no build-time date gets baked in", () => {
    expect(renderToString(<Show />)).toContain("unknown");
  });

  it("is the local date in the browser", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 30, 23, 30));
    render(<Show />);
    expect(screen.getByText("2026-11-30")).toBeInTheDocument();
  });

  it("uses an explicit date when given (tests, history views)", () => {
    expect(renderToString(<Show override="2026-01-15" />)).toContain("2026-01-15");
  });
});
