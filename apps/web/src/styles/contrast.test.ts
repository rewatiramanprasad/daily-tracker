import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Reads `--name: #hex;` tokens from one CSS block, e.g. ":root" or ".dark". */
function tokens(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`${selector} block not found`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2]]),
  );
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio, 1–21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

// [text, background, minimum ratio]. 4.5 = normal text (WCAG 1.4.3), 3 = UI shapes (1.4.11).
const PAIRS: [string, string, number][] = [
  ["foreground", "background", 4.5],
  ["foreground", "card", 4.5],
  ["muted-foreground", "background", 4.5],
  ["muted-foreground", "card", 4.5],
  ["muted-foreground", "muted", 4.5],
  ["primary-foreground", "primary", 4.5],
  ["primary", "card", 4.5], // links and green numbers
  ["success", "card", 4.5],
  ["warning", "card", 4.5],
  ["danger", "card", 4.5],
  ["primary-soft-foreground", "primary-soft", 4.5],
  ["warning-soft-foreground", "warning-soft", 4.5],
  ["danger-soft-foreground", "danger-soft", 4.5],
  // Section accents: water / money / habits, as text on cards and on their soft chips
  ["water", "card", 4.5],
  ["money", "card", 4.5],
  ["habit", "card", 4.5],
  ["water-soft-foreground", "water-soft", 4.5],
  ["money-soft-foreground", "money-soft", 4.5],
  ["habit-soft-foreground", "habit-soft", 4.5],
  // Today's gradient header: white text must read on both ends
  ["hero-foreground", "hero-from", 4.5],
  ["hero-foreground", "hero-to", 4.5],
  // Page headers in each section's colour
  ["hero-foreground", "hero-water-from", 4.5],
  ["hero-foreground", "hero-water-to", 4.5],
  ["hero-foreground", "hero-money-from", 4.5],
  ["hero-foreground", "hero-money-to", 4.5],
  ["hero-foreground", "hero-habit-from", 4.5],
  ["hero-foreground", "hero-habit-to", 4.5],
  ["primary", "background", 3], // button shape against the page
  ["border-strong", "card", 3], // input outlines
];

describe.each([":root", ".dark"])("colour tokens in %s", (selector) => {
  const t = tokens(css, selector);

  it.each(PAIRS)("%s on %s has contrast ≥ %s", (fg, bg, min) => {
    expect(t[fg], `--${fg} missing`).toBeDefined();
    expect(t[bg], `--${bg} missing`).toBeDefined();
    expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(min);
  });
});

describe("contrast()", () => {
  it("matches known WCAG values", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrast("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });
});
