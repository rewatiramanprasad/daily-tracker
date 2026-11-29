import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "./theme-provider";
import { ThemeToggle } from "./theme-toggle";

let prefersDark = false;

beforeEach(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes("dark") && prefersDark,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    onchange: null,
    dispatchEvent: vi.fn(),
  }));
});

afterEach(() => {
  localStorage.clear();
  document.documentElement.className = "";
  prefersDark = false;
});

function setup() {
  render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>,
  );
  return userEvent.setup();
}

describe("ThemeToggle", () => {
  it("offers light, dark and system, with system as the default", async () => {
    setup();
    const group = screen.getByRole("radiogroup", { name: /theme/i });
    expect(group).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("radio", { name: /system/i })).toBeChecked());
    expect(screen.getByRole("radio", { name: /light/i })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: /dark/i })).not.toBeChecked();
  });

  it("switches to dark mode and remembers it", async () => {
    const user = setup();
    await user.click(screen.getByRole("radio", { name: /dark/i }));
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
    expect(screen.getByRole("radio", { name: /dark/i })).toBeChecked();
    expect(localStorage.getItem("theme")).toBe("dark");
  });

  it("switches back to light mode", async () => {
    const user = setup();
    await user.click(screen.getByRole("radio", { name: /dark/i }));
    await user.click(screen.getByRole("radio", { name: /light/i }));
    await waitFor(() => expect(document.documentElement).not.toHaveClass("dark"));
    expect(document.documentElement).toHaveClass("light");
  });

  it("follows the phone's setting in system mode", async () => {
    prefersDark = true;
    setup();
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
  });
});
