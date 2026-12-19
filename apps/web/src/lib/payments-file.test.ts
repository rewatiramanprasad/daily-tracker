import { describe, expect, it } from "vitest";
import { readGpayStatement, readPaymentsFile } from "./payments-file";

/** One entry the way Google Takeout's Google Pay "My Activity.html" writes it. */
function activity(line: string, when: string, details = "Completed") {
  return `<div class="outer-cell mdl-cell mdl-cell--12-col mdl-shadow--2dp"><div class="mdl-grid">
<div class="header-cell mdl-cell mdl-cell--12-col"><p class="mdl-typography--title">Google Pay<br></p></div>
<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">${line}<br>${when}<br></div>
<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1 mdl-typography--text-right"></div>
<div class="content-cell mdl-cell mdl-cell--12-col mdl-typography--caption"><b>Products:</b><br>&emsp;Google Pay<br><b>Details:</b><br>&emsp;${details}<br></div>
</div></div>`;
}

const page = (...cells: string[]) =>
  `<html><head><meta charset="utf-8"></head><body><div class="mdl-grid">${cells.join("")}</div></body></html>`;

describe("Google Pay My Activity (HTML)", () => {
  it("reads payments you made, with date, payee and amount", () => {
    const out = readPaymentsFile(
      "My Activity.html",
      page(
        activity("Paid ₹420.00 to SWIGGY using Bank Account XXXXXXXX1234", "14 Dec 2026, 13:05:22 IST"),
        activity("Sent ₹1,250.50 to Adarsh Raj using Bank Account XXXXXXXX1234", "Dec 12, 2026, 9:41:03 PM GMT+05:30"),
      ),
    );
    expect(out.payments).toEqual([
      expect.objectContaining({ date: "2026-12-14", payee: "SWIGGY", amount: "420.00" }),
      expect.objectContaining({ date: "2026-12-12", payee: "Adarsh Raj", amount: "1250.50" }),
    ]);
    expect(out.skipped).toEqual({ received: 0, failed: 0 });
  });

  it("skips money you received and payments that failed", () => {
    const out = readPaymentsFile(
      "My Activity.html",
      page(
        activity("Received ₹500.00 from Raman", "10 Dec 2026, 10:00:00 IST"),
        activity("Paid ₹99.00 to Rapido using Bank Account XXXX1234", "10 Dec 2026, 11:00:00 IST", "Failed"),
        activity("Paid ₹85.00 to Rapido using Bank Account XXXX1234", "10 Dec 2026, 11:01:00 IST"),
      ),
    );
    expect(out.payments.map((p) => p.amount)).toEqual(["85.00"]);
    expect(out.skipped).toEqual({ received: 1, failed: 1 });
  });

  it("keeps money received separately, with who sent it", () => {
    const out = readPaymentsFile(
      "My Activity.html",
      page(activity("Received ₹600.00 from ADARSH RAJ", "15 Dec 2026, 10:00:00 IST")),
    );
    expect(out.received).toEqual([
      { ref: expect.stringMatching(/^gp-/), date: "2026-12-15", payee: "ADARSH RAJ", amount: "600.00" },
    ]);
  });

  it("gives each payment a stable id, the same every time you upload the file", () => {
    const file = page(
      activity("Paid ₹85.00 to Rapido using Bank Account XXXX1234", "10 Dec 2026, 11:01:00 IST"),
      activity("Paid ₹85.00 to Rapido using Bank Account XXXX1234", "10 Dec 2026, 18:30:00 IST"),
    );
    const a = readPaymentsFile("My Activity.html", file).payments;
    const b = readPaymentsFile("My Activity.html", file).payments;
    expect(a.map((p) => p.ref)).toEqual(b.map((p) => p.ref));
    expect(a[0].ref).not.toBe(a[1].ref); // same amount, different time
    expect(a[0].ref).toMatch(/^gp-[0-9a-f]{16}$/);
  });

  it("ignores entries that are not payments", () => {
    const out = readPaymentsFile(
      "My Activity.html",
      page(activity("Used Google Pay", "10 Dec 2026, 11:01:00 IST")),
    );
    expect(out.payments).toEqual([]);
  });
});

describe("CSV exports", () => {
  it("reads a debit / credit bank statement", () => {
    const csv = [
      "Date,Narration,Debit,Credit,Balance",
      '14/12/2026,"UPI-SHARMA KIRANA-sharma@okaxis",640.00,,10000',
      "13/12/2026,SALARY,,50000.00,10640",
    ].join("\n");
    const out = readPaymentsFile("statement.csv", csv);
    expect(out.payments).toEqual([
      expect.objectContaining({ date: "2026-12-14", payee: "SHARMA KIRANA", amount: "640.00" }),
    ]);
    expect(out.skipped.received).toBe(1);
  });

  it("reads one amount column with a type, and other date styles", () => {
    const csv = [
      "Transaction Date,Payee,Amount,Type",
      "2026-12-14,Swiggy,₹420,Debit",
      "14-Dec-2026,Raman,500,Credit",
      "12 Dec 2026,Blinkit,\"1,020.40\",DR",
    ].join("\r\n");
    const out = readPaymentsFile("gpay.csv", csv);
    expect(out.payments.map((p) => [p.date, p.payee, p.amount])).toEqual([
      ["2026-12-14", "Swiggy", "420.00"],
      ["2026-12-12", "Blinkit", "1020.40"],
    ]);
  });

  it("reads an Amount column with a Dr/Cr column next to it", () => {
    const csv = [
      "Txn Date,Description,Amount,Dr/Cr,Balance",
      "14/12/2026,UPI/Swiggy/swiggy@icici,420.00,DR,9580.00",
      "15/12/2026,UPI/Adarsh Raj/adarsh@okaxis,600.00,CR,10180.00",
    ].join("\n");
    const out = readPaymentsFile("statement.csv", csv);
    expect(out.payments.map((p) => [p.payee, p.amount])).toEqual([["Swiggy", "420.00"]]);
    expect(out.received.map((p) => [p.payee, p.amount])).toEqual([["Adarsh Raj", "600.00"]]);
  });

  it("reads month-first dates when the file shows that's how it's written", () => {
    const csv = [
      "Date,Payee,Amount,Type",
      "12/14/2026,Swiggy,420,Debit", // 14 can only be the day: this file is month first
      "12/05/2026,Rapido,85,Debit",
    ].join("\n");
    const out = readPaymentsFile("x.csv", csv);
    expect(out.payments.map((p) => p.date)).toEqual(["2026-12-14", "2026-12-05"]);
  });

  it("keeps Indian day-first dates as they are", () => {
    const csv = ["Date,Payee,Amount,Type", "14/12/2026,Swiggy,420,Debit", "05/12/2026,Rapido,85,Debit"].join("\n");
    expect(readPaymentsFile("x.csv", csv).payments.map((p) => p.date)).toEqual(["2026-12-14", "2026-12-05"]);
  });

  it("treats negative amounts as money going out", () => {
    const csv = ["date,description,amount", "2026-12-14,Swiggy,-420", "2026-12-14,Refund,50"].join("\n");
    const out = readPaymentsFile("x.csv", csv);
    expect(out.payments.map((p) => p.payee)).toEqual(["Swiggy"]);
    expect(out.skipped.received).toBe(1);
    expect(out.received.map((p) => [p.payee, p.amount])).toEqual([["Refund", "50.00"]]);
  });

  it("explains files it cannot read", () => {
    expect(() => readPaymentsFile("x.csv", "foo,bar\n1,2")).toThrow(/date/i);
    expect(() => readPaymentsFile("photo.pdf", "%PDF-1.7")).toThrow(/html or csv/i);
  });
});

describe("GPay app statement (PDF)", () => {
  const lines = [
    "Transaction statement",
    "Transaction statement period  Sent  Received",
    "01 November 2026 - 30 November 2026  ₹1,770  ₹150",
    "Date & time  Transaction details  Amount",
    "01 Nov, 2026  Paid to Test Shop  ₹20",
    "05:49 PM  UPI Transaction ID: 111111111111",
    "Paid by Test Bank 0001",
    "02 Nov, 2026  Received from TEST FRIEND  ₹150",
    "02:12 AM  UPI Transaction ID: 222222222222",
    "Paid to Test Bank 0001",
    "Page 1 of 2",
    "14 Nov, 2026  Paid to Very Long Company Name Private  ₹1,250.50",
    "09:00 AM  Limited  UPI Transaction ID: 333333333333",
    "Paid by Test Bank 0001",
    "15 Nov, 2026  Paid to DMRC  ₹499.50",
    "10:00 AM  UPI Transaction ID: 444444444444",
    "Paid by Test Bank 0001",
  ];

  it("reads payments made and money received", () => {
    const out = readGpayStatement(lines);
    expect(out.payments.map((p) => [p.date, p.payee, p.amount])).toEqual([
      ["2026-11-01", "Test Shop", "20.00"],
      ["2026-11-14", "Very Long Company Name Private Limited", "1250.50"],
      ["2026-11-15", "DMRC", "499.50"],
    ]);
    expect(out.received.map((p) => [p.date, p.payee, p.amount])).toEqual([["2026-11-02", "TEST FRIEND", "150.00"]]);
    expect(out.skipped).toEqual({ received: 1, failed: 0 });
  });

  it("uses the UPI transaction ID for a stable ref", () => {
    const [a] = readGpayStatement(lines).payments;
    const [b] = readGpayStatement([...lines].reverse().reverse()).payments;
    expect(a.ref).toBe(b.ref);
    expect(a.ref).toMatch(/^gp-[0-9a-f]{16}$/);
    const moved = readGpayStatement(["Page 9", ...lines]).payments[0];
    expect(moved.ref).toBe(a.ref);
  });

  it("checks its reading against the statement's own Sent total", () => {
    const out = readGpayStatement(lines);
    expect(out.check).toEqual({ sent: { expected: "1770.00", read: "1770.00" }, received: { expected: "150.00", read: "150.00" } });
  });

  it("explains a PDF that isn't a GPay statement", () => {
    expect(() => readGpayStatement(["Invoice", "Total in INR ₹19,500.00"])).toThrow(/gpay statement/i);
  });
});
