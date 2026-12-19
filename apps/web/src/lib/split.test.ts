import { describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { equalShares, statementMessage, whatsappUrl } from "./split";

describe("equalShares", () => {
  it("splits between me and friends; friends get their equal part", () => {
    expect(equalShares("300", 1, true)).toEqual(["150.00"]);
    expect(equalShares("300", 2, true)).toEqual(["100.00", "100.00"]);
  });

  it("keeps the odd paisa with me so friends never owe more than their part", () => {
    expect(equalShares("100", 2, true)).toEqual(["33.33", "33.33"]);
  });

  it("when I only paid for them, friends cover the whole amount", () => {
    expect(equalShares("200", 1, false)).toEqual(["200.00"]);
    // 100 / 3 = 33.33 r 0.01 → the first friend takes the extra paisa, total stays 100
    expect(equalShares("100", 3, false)).toEqual(["33.34", "33.33", "33.33"]);
  });

  it("is empty with no friends or no valid amount", () => {
    expect(equalShares("300", 0, true)).toEqual([]);
    expect(equalShares("", 2, true)).toEqual(["0.00", "0.00"]);
  });
});

const statement: Schemas["FriendStatement"] = {
  friend: { id: "f-1", name: "Rahul" },
  items: [
    {
      split_id: "s-1",
      expense_id: "e-1",
      spent_on: "2026-11-05",
      category: "Food › Lunch",
      note: "Thali",
      total: "300.00",
      share: "150.00",
      paid: false,
      direction: "they_owe",
      claimed: false,
    },
    {
      split_id: "s-2",
      expense_id: "e-2",
      spent_on: "2026-11-20",
      category: "Travel › Metro",
      note: null,
      total: "80.00",
      share: "40.00",
      paid: false,
      direction: "they_owe",
      claimed: false,
    },
  ],
  total_share: "190.00",
  total_paid: "0.00",
  i_owe: "0.00",
  net: "190.00",
  linked: false,
  pay_to: null,
  claim: null,
};

describe("statementMessage", () => {
  it("lists when, what and how much, then the total", () => {
    expect(statementMessage(statement, "November 2026")).toBe(
      [
        "Hi Rahul 👋",
        "Here's what I paid for you (November 2026):",
        "",
        "• 5 Nov · Food › Lunch (Thali): ₹150.00 of ₹300.00",
        "• 20 Nov · Travel › Metro: ₹40.00 of ₹80.00",
        "",
        "Total: ₹190.00",
      ].join("\n"),
    );
  });
});

describe("statementMessage with a connected friend", () => {
  it("only asks for what they owe, not what I owe them", () => {
    const mixed: Schemas["FriendStatement"] = {
      ...statement,
      items: [
        statement.items[0],
        { ...statement.items[1], split_id: "s-3", direction: "i_owe", category: "Travel › Cab" },
      ],
      total_share: "150.00",
    };
    const text = statementMessage(mixed, "November 2026");
    expect(text).toContain("Food › Lunch");
    expect(text).not.toContain("Travel › Cab");
    expect(text).toContain("Total: ₹150.00");
  });
});

describe("whatsappUrl", () => {
  it("opens WhatsApp with the message ready to send", () => {
    expect(whatsappUrl("Hi Rahul\nTotal: ₹1")).toBe(
      "https://wa.me/?text=Hi%20Rahul%0ATotal%3A%20%E2%82%B91",
    );
  });
});

describe("statementMessage with paid shares", () => {
  it("leaves out shares already paid back", () => {
    const partly = {
      ...statement,
      items: statement.items.map((i, n) => ({ ...i, paid: n === 0 })),
      total_share: "40.00",
      total_paid: "150.00",
    };
    const text = statementMessage(partly, "November 2026");
    expect(text).not.toContain("Food › Lunch");
    expect(text).toContain("• 20 Nov · Travel › Metro: ₹40.00 of ₹80.00");
    expect(text).toContain("Total: ₹40.00");
  });
});

describe("statementMessage with payment details", () => {
  const ORIGIN = "https://daily-tracker.app";

  it("adds a one-tap UPI pay link for what's still owed", () => {
    const text = statementMessage(statement, "November 2026", {
      origin: ORIGIN,
      name: "Raman",
      upiId: "raman@okaxis",
      mobile: null,
    });
    expect(text).toContain(
      "Pay by UPI: https://daily-tracker.app/pay?pa=raman%40okaxis&pn=Raman&am=190.00&tn=November%202026",
    );
    expect(text).toContain("UPI ID: raman@okaxis");
  });

  it("gives the mobile number for GPay / PhonePe / Paytm too", () => {
    const text = statementMessage(statement, "November 2026", {
      origin: ORIGIN,
      name: null,
      upiId: null,
      mobile: "9876543210",
    });
    expect(text).toContain("GPay / PhonePe / Paytm: 98765 43210");
    expect(text).not.toContain("/pay?");
  });

  it("adds nothing when no payment details are saved", () => {
    const text = statementMessage(statement, "November 2026", {
      origin: ORIGIN,
      name: null,
      upiId: null,
      mobile: null,
    });
    expect(text.endsWith("Total: ₹190.00")).toBe(true);
  });
});
