import { describe, expect, it } from "vitest";
import { formatMobile, isUpiId, parsePayLink, payPageUrl, upiUri } from "./upi";

describe("upiUri", () => {
  it("builds the standard UPI intent that GPay, PhonePe, Paytm and BHIM open", () => {
    expect(upiUri({ pa: "raman@okaxis", pn: "Raman", am: "190", tn: "Lunch split" })).toBe(
      "upi://pay?pa=raman%40okaxis&pn=Raman&am=190.00&cu=INR&tn=Lunch%20split",
    );
  });
});

describe("payPageUrl", () => {
  it("links to our public pay page, which WhatsApp shows as a tappable https link", () => {
    expect(
      payPageUrl("https://daily-tracker.app", { pa: "raman@okaxis", pn: "Raman P", am: "190.5" }),
    ).toBe("https://daily-tracker.app/pay?pa=raman%40okaxis&pn=Raman%20P&am=190.50");
  });
});

describe("parsePayLink", () => {
  it("reads a valid link", () => {
    expect(parsePayLink(new URLSearchParams("pa=raman%40okaxis&pn=Raman&am=190.00&tn=Nov"))).toEqual({
      pa: "raman@okaxis",
      pn: "Raman",
      am: "190.00",
      tn: "Nov",
    });
  });

  it.each([
    ["missing UPI ID", "am=10"],
    ["bad UPI ID", "pa=raman&am=10"],
    ["missing amount", "pa=raman@okaxis"],
    ["zero amount", "pa=raman@okaxis&am=0"],
    ["silly amount", "pa=raman@okaxis&am=1e9"],
  ])("rejects a link with a %s", (_, query) => {
    expect(parsePayLink(new URLSearchParams(query))).toBeNull();
  });

  it("keeps names short", () => {
    const link = parsePayLink(new URLSearchParams(`pa=ab@ok&am=1&pn=${"x".repeat(200)}`));
    expect(link?.pn).toHaveLength(50);
  });
});

describe("isUpiId / formatMobile", () => {
  it("checks the name@bank shape", () => {
    expect(isUpiId("raman.p@okaxis")).toBe(true);
    expect(isUpiId("raman")).toBe(false);
  });

  it("spaces a mobile number for reading", () => {
    expect(formatMobile("9876543210")).toBe("98765 43210");
  });
});
