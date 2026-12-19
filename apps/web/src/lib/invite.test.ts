import { describe, expect, it } from "vitest";
import { inviteMessage, inviteUrl, safeNext } from "./invite";

describe("safeNext", () => {
  it("keeps paths inside this site", () => {
    expect(safeNext("/join/abc")).toBe("/join/abc");
    expect(safeNext("/split?x=1")).toBe("/split?x=1");
  });

  it("falls back to Today for anything else, so login can't send you to another site", () => {
    for (const bad of [null, "", "https://evil.test", "//evil.test", "/\\evil.test", "join"]) {
      expect(safeNext(bad)).toBe("/today");
    }
  });
});

describe("invite links", () => {
  it("points at the join page", () => {
    expect(inviteUrl("https://app.test", "tok_123-abc")).toBe("https://app.test/join/tok_123-abc");
  });

  it("writes a friendly WhatsApp message with what they owe", () => {
    expect(inviteMessage("Adarsh", "Raman", "600.00", "https://app.test/join/t")).toBe(
      [
        "Hi Adarsh 👋",
        "I track our shared expenses on Daily Tracker (you owe ₹600.00 so far).",
        "Join with this link to see every split and add your own:",
        "https://app.test/join/t",
        "",
        "— Raman",
      ].join("\n"),
    );
  });

  it("leaves out the amount and the sign-off when there's nothing to say", () => {
    const text = inviteMessage("Adarsh", null, "0.00", "https://app.test/join/t");
    expect(text).toContain("I track our shared expenses on Daily Tracker.");
    expect(text).not.toContain("—");
  });
});
