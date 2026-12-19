/**
 * Reads payments out of an exported file, entirely in the browser (the file is never uploaded):
 * - Google Takeout → Google Pay → "My Activity.html"
 * - a CSV from a bank or payments app (debit/credit columns, or one signed amount)
 */

export type FilePayment = {
  /** Stable id for this payment, so importing the same file twice adds nothing. */
  ref: string;
  date: string; // YYYY-MM-DD
  payee: string;
  amount: string; // "420.00"
};

/** For a GPay statement: its own totals next to what was read, so a mismatch shows. */
export type StatementCheck = {
  sent: { expected: string; read: string };
  received: { expected: string; read: string };
};

export type ReadResult = {
  payments: FilePayment[];
  /** Money that came in (payee = who sent it), to match against friends paying you back. */
  received: FilePayment[];
  skipped: { received: number; failed: number };
  check?: StatementCheck;
};

export function readPaymentsFile(fileName: string, text: string): ReadResult {
  const name = fileName.toLowerCase();
  if (name.endsWith(".html") || name.endsWith(".htm") || /^\s*</.test(text)) {
    return readActivityHtml(text);
  }
  if (name.endsWith(".csv")) return readCsv(text);
  throw new Error("Choose a GPay statement PDF, an HTML or CSV file (from Google Takeout or your bank).");
}

// ---------- shared helpers ----------

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

const NUMERIC_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/;

/** Indian files write the day first (14/12/2026). Only when some date can't be day-first
 *  (12/14/2026) is the whole file read month first. */
function isMonthFirst(dates: string[]): boolean {
  return dates.some((d) => {
    const m = d.trim().match(NUMERIC_DATE);
    return !!m && +m[2] > 12;
  });
}

/** "14 Dec 2026", "Dec 14, 2026", "14-Dec-2026", "2026-12-14", "14/12/2026" (Indian day first). */
export function parseDate(raw: string, monthFirst = false): string | null {
  const s = raw.trim().toLowerCase();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(NUMERIC_DATE);
  if (m) return monthFirst ? iso(+m[3], +m[1], +m[2]) : iso(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{1,2})[\s-]+([a-z]{3})[a-z]*[\s,-]+(\d{2,4})/);
  if (m && MONTHS.includes(m[2])) return iso(+m[3], MONTHS.indexOf(m[2]) + 1, +m[1]);
  m = s.match(/^([a-z]{3})[a-z]*\s+(\d{1,2}),?\s+(\d{4})/);
  if (m && MONTHS.includes(m[1])) return iso(+m[3], MONTHS.indexOf(m[1]) + 1, +m[2]);
  return null;
}

/** "₹1,250.5" → 1250.5; NaN when it isn't a number. */
function money(raw: string): number {
  const cleaned = raw.replace(/[₹,\s]|rs\.?|inr/gi, "");
  return cleaned ? Number(cleaned) : NaN;
}

/** A 64-bit FNV-1a hash as 16 hex characters: short, stable, and doesn't reveal the payment. */
function hash(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}

/** The same payment always gets the same ref; `seen` keeps true repeats in one file apart. */
function refFor(source: string, seen: Map<string, number>): string {
  const n = seen.get(source) ?? 0;
  seen.set(source, n + 1);
  return `gp-${hash(n ? `${source}#${n}` : source)}`;
}

// ---------- Google Pay "My Activity.html" ----------

const ACTIVITY = /^(paid|sent|received)\s+₹\s*([\d,]+(?:\.\d+)?)(?:\s+(?:to|from)\s+(.+?))?(?:\s+using\s+.*)?$/i;

function readActivityHtml(html: string): ReadResult {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out: ReadResult = { payments: [], received: [], skipped: { received: 0, failed: 0 } };
  const seen = new Map<string, number>();

  for (const cell of doc.querySelectorAll(".outer-cell")) {
    const body = cell.querySelector(".content-cell");
    if (!body) continue;
    const lines = textLines(body);
    const match = lines[0]?.match(ACTIVITY);
    const date = lines[1] ? parseDate(lines[1]) : null;
    if (!match || !date) continue;

    const details = (cell.querySelector(".mdl-typography--caption")?.textContent ?? "").toLowerCase();
    if (/failed|declined|cancelled|pending/.test(details)) {
      out.skipped.failed++;
      continue;
    }
    const amount = money(match[2]);
    if (!(amount > 0)) continue;
    const incoming = match[1].toLowerCase() === "received";
    if (incoming) out.skipped.received++;
    (incoming ? out.received : out.payments).push({
      ref: refFor(`${lines[0]}|${lines[1]}`, seen),
      date,
      payee: (match[3] ?? "Someone").trim(),
      amount: amount.toFixed(2),
    });
  }
  return out;
}

/** The text of an element split at <br>s, trimmed, without empty lines. */
function textLines(el: Element): string[] {
  const lines: string[] = [""];
  for (const node of el.childNodes) {
    if (node.nodeName === "BR") lines.push("");
    else lines[lines.length - 1] += node.textContent ?? "";
  }
  return lines.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
}

// ---------- CSV ----------

/** Splits CSV text into rows, handling "quoted, values" and "" escapes. */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter((r) => r.some((v) => v.trim()));
}

function column(header: string[], names: RegExp[], skip: number[] = []): number {
  for (const re of names) {
    const i = header.findIndex((h, j) => !skip.includes(j) && re.test(h));
    if (i >= 0) return i;
  }
  return -1;
}

/** "UPI-SHARMA KIRANA-sharma@okaxis-…" → "SHARMA KIRANA". */
function cleanPayee(raw: string): string {
  const s = raw.trim();
  const upi = s.match(/^upi[/-]([^/-]+)/i);
  return (upi ? upi[1] : s).trim() || "Someone";
}

function readCsv(text: string): ReadResult {
  const [header, ...rows] = csvRows(text.replace(/^\uFEFF/, ""));
  const h = (header ?? []).map((x) => x.trim().toLowerCase());
  const dateCol = column(h, [/date/]);
  const payeeCol = column(h, [
    /payee|merchant|paid to|^to$|name/,
    /narration|description|particulars|details|remarks/,
  ]);
  // A "Dr/Cr" or "Type" column says which way the money went; it is not a debit column.
  const typeCol = column(h, [/^type$|dr\s*\/\s*cr|cr\s*\/\s*dr|transaction type/]);
  const skip = typeCol >= 0 ? [typeCol] : [];
  const debitCol = column(h, [/debit|withdrawal|^dr\.?$/], skip);
  const creditCol = column(h, [/credit|deposit|^cr\.?$/], skip);
  const amountCol = column(h, [/amount/], skip);
  if (dateCol < 0 || payeeCol < 0 || (debitCol < 0 && amountCol < 0)) {
    throw new Error("This CSV needs a date, a payee/description and an amount column.");
  }

  const out: ReadResult = { payments: [], received: [], skipped: { received: 0, failed: 0 } };
  const seen = new Map<string, number>();
  const monthFirst = isMonthFirst(rows.map((r) => r[dateCol] ?? ""));
  for (const r of rows) {
    const date = parseDate(r[dateCol] ?? "", monthFirst);
    if (!date) continue;
    let amount: number;
    if (debitCol >= 0) {
      amount = money(r[debitCol] ?? "");
      if (!(amount > 0)) {
        const credit = creditCol >= 0 ? money(r[creditCol] ?? "") : NaN;
        if (credit > 0) {
          out.skipped.received++;
          out.received.push({
            ref: refFor(r.join("|"), seen),
            date,
            payee: cleanPayee(r[payeeCol] ?? ""),
            amount: credit.toFixed(2),
          });
        }
        continue;
      }
    } else {
      amount = money(r[amountCol] ?? "");
      const type = typeCol >= 0 ? (r[typeCol] ?? "").trim().toLowerCase() : "";
      const incoming = type ? /^(cr|credit|received)/.test(type) : amount > 0;
      amount = Math.abs(amount);
      if (!(amount > 0)) continue;
      if (incoming) {
        out.skipped.received++;
        out.received.push({
          ref: refFor(r.join("|"), seen),
          date,
          payee: cleanPayee(r[payeeCol] ?? ""),
          amount: amount.toFixed(2),
        });
        continue;
      }
    }
    out.payments.push({
      ref: refFor(r.join("|"), seen),
      date,
      payee: cleanPayee(r[payeeCol] ?? ""),
      amount: amount.toFixed(2),
    });
  }
  return out;
}

// ---------- GPay app statement (PDF, as text lines) ----------

const STATEMENT_ROW =
  /^(\d{1,2} [A-Za-z]{3},? \d{4})\s+(Paid to|Received from)\s+(.+?)\s+₹\s?([\d,]+(?:\.\d+)?)$/;
const TIME_ROW = /^\d{1,2}:\d{2}\s?[AP]M\s*(.*?)\s*UPI Transaction ID:\s*(\d+)/i;
const TOTALS = /₹\s?([\d,]+(?:\.\d+)?)\s+₹\s?([\d,]+(?:\.\d+)?)\s*$/;

/** GPay → Profile → Statements: "Paid to X ₹20 / 05:49 PM UPI Transaction ID: …" rows. */
export function readGpayStatement(lines: string[]): ReadResult {
  const out: ReadResult = { payments: [], received: [], skipped: { received: 0, failed: 0 } };
  let totals: [number, number] | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\s+/g, " ").trim();
    if (!totals && /statement period/i.test(lines[i - 1] ?? "")) {
      const t = line.match(TOTALS);
      if (t) totals = [money(t[1]), money(t[2])];
    }
    const row = line.match(STATEMENT_ROW);
    if (!row) continue;
    const date = parseDate(row[1].replace(",", ""));
    const amount = money(row[4]);
    if (!date || !(amount > 0)) continue;
    // The next line has the time, any wrapped end of the name, and the UPI transaction ID.
    const next = (lines[i + 1] ?? "").replace(/\s+/g, " ").trim().match(TIME_ROW);
    const payee = [row[3], next?.[1]].filter(Boolean).join(" ").trim();
    const ref = `gp-${hash(next ? `upi:${next[2]}` : `${line}|${lines[i + 1] ?? ""}`)}`;
    const payment = { ref, date, payee, amount: amount.toFixed(2) };
    if (row[2] === "Received from") {
      out.skipped.received++;
      out.received.push(payment);
    } else {
      out.payments.push(payment);
    }
  }

  if (!out.payments.length && !out.received.length) {
    throw new Error("This PDF doesn't look like a GPay statement (GPay → Profile → Statements).");
  }
  if (totals) {
    const sum = (ps: FilePayment[]) => ps.reduce((s, p) => s + Number(p.amount), 0).toFixed(2);
    out.check = {
      sent: { expected: totals[0].toFixed(2), read: sum(out.payments) },
      received: { expected: totals[1].toFixed(2), read: sum(out.received) },
    };
  }
  return out;
}

/** Any supported export: GPay statement PDF, Google Takeout HTML, or a CSV. */
export async function readPaymentsUpload(file: File): Promise<ReadResult> {
  if (file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf") {
    const { pdfLines } = await import("./pdf-lines");
    return readGpayStatement(await pdfLines(await file.arrayBuffer()));
  }
  return readPaymentsFile(file.name, await file.text());
}
