import { describe, expect, it } from "vitest";
import manifest from "./manifest";

describe("web app manifest", () => {
  const m = manifest();

  it("installs as a standalone app named Daily Tracker", () => {
    expect(m.name).toBe("Daily Tracker");
    expect(m.short_name).toBe("Daily Tracker");
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/today");
    expect(m.theme_color).toBe("#047857");
  });

  it("has normal and maskable icons for Android home screens", () => {
    const icons = m.icons ?? [];
    expect(icons).toContainEqual(expect.objectContaining({ src: "/icon-192.png", sizes: "192x192" }));
    expect(icons).toContainEqual(expect.objectContaining({ src: "/icon-512.png", sizes: "512x512" }));
    expect(icons).toContainEqual(
      expect.objectContaining({ src: "/icon-maskable-512.png", purpose: "maskable" }),
    );
  });
});
