"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { UploadIcon } from "@/components/icons";
import { NO_SPLIT, SplitSection, sharesFor, type SplitState } from "@/components/split-section";
import { Skeleton } from "@/components/states";
import { useNotify } from "@/components/toast";
import { Button, Card, CardHeader, ErrorMessage, Field, SelectField } from "@/components/ui";
import type { Schemas } from "@/lib/api/client";
import { formatMoney, friendlyDate } from "@/lib/format";
import { readPaymentsUpload, type FilePayment, type StatementCheck } from "@/lib/payments-file";
import {
  useCategories,
  useImportPayments,
  useMarkRepaid,
  useMatchReceived,
  useSuggestImports,
} from "@/lib/queries";
import { useToday } from "@/lib/use-today";

/** The API takes at most 300 payments per call. */
const BATCH = 300;

type Row = FilePayment & {
  on: boolean;
  categoryId: string;
  note: string;
  source: Schemas["Suggestion"]["source"];
  duplicate: Schemas["Suggestion"]["duplicate"];
  /** The user picked this row's category themselves, so payee-wide changes leave it alone. */
  touched: boolean;
  split: SplitState;
};

type Summary = { received: number; failed: number; already: number; duplicates: number };

const sameP = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function chunks<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += BATCH) out.push(items.slice(i, i + BATCH));
  return out;
}

/** Waits for the browser's date (see useToday), then renders the page. */
export function ImportPayments({ today: override }: { today?: string }) {
  const today = useToday(override);
  if (!today) return <Skeleton />;
  return <Importer today={today} />;
}

/** Upload a GPay / bank export, check each payment's category, note and split, then add them. */
function Importer({ today }: { today: string }) {
  const router = useRouter();
  const notify = useNotify();
  const categories = useCategories();
  const suggest = useSuggestImports();
  const matchReceived = useMatchReceived();
  const [repaid, setRepaid] = useState<Schemas["ReceivedMatch"][]>([]);
  const [check, setCheck] = useState<StatementCheck | null>(null);
  const save = useImportPayments();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [reading, setReading] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setRows(null);
    setRepaid([]);
    setCheck(null);
    setReading(true);
    try {
      const { payments, received, skipped, check: totals } = await readPaymentsUpload(file);
      setCheck(totals ?? null);
      for (const part of chunks(received)) {
        const found = await matchReceived.mutateAsync(
          part.map(({ ref, payee, amount, date }) => ({ ref, payer: payee, amount, date })),
        );
        setRepaid((cur) => [...cur, ...found]);
      }
      const suggestions = new Map<string, Schemas["Suggestion"]>();
      for (const part of chunks(payments)) {
        const res = await suggest.mutateAsync(
          part.map(({ ref, payee, amount, date }) => ({ ref, payee, amount, spent_on: date })),
        );
        for (const s of res) suggestions.set(s.ref, s);
      }
      const fresh = payments.filter((p) => !suggestions.get(p.ref)?.imported);
      setSummary({
        ...skipped,
        already: payments.length - fresh.length,
        duplicates: fresh.filter((p) => suggestions.get(p.ref)?.duplicate).length,
      });
      setRows(
        fresh.map((p) => {
          const s = suggestions.get(p.ref);
          return {
            ...p,
            // Probably already added by hand: start unticked, but let the user add it anyway.
            on: !s?.duplicate,
            duplicate: s?.duplicate ?? null,
            categoryId: s?.category_id ?? "",
            note: s?.note ?? "",
            source: s?.source ?? null,
            touched: false,
            split: NO_SPLIT,
          };
        }),
      );
    } catch (e) {
      setError(e);
    } finally {
      setReading(false);
    }
  }

  function update(i: number, change: Partial<Row>) {
    setRows((cur) => cur && cur.map((r, j) => (j === i ? { ...r, ...change } : r)));
  }

  /** A category picked for one payment also goes to the payee's other untouched payments. */
  function pickCategory(i: number, categoryId: string) {
    setRows(
      (cur) =>
        cur &&
        cur.map((r, j) =>
          j === i
            ? { ...r, categoryId, touched: true, source: null }
            : !r.touched && sameP(r.payee, cur[i].payee)
              ? { ...r, categoryId, source: null }
              : r,
        ),
    );
  }

  const picked = (rows ?? []).filter((r) => r.on);
  const missing = picked.filter((r) => !r.categoryId).length;
  const [showMissing, setShowMissing] = useState(false);

  async function onImport() {
    if (missing) {
      setShowMissing(true);
      return;
    }
    setShowMissing(false);
    const items: Schemas["ImportItem"][] = picked.map((r) => ({
      ref: r.ref,
      payee: r.payee,
      category_id: r.categoryId,
      amount: r.amount,
      spent_on: r.date,
      payment_mode: "upi",
      note: r.note.trim() || null,
      splits: r.split.on ? sharesFor(r.split, r.amount) : [],
    }));
    let created = 0;
    try {
      for (const part of chunks(items)) created += (await save.mutateAsync(part)).created;
    } catch {
      return; // shown below via save.error
    }
    notify(`Added ${created} expense${created === 1 ? "" : "s"} from your file`, "✅");
    router.push("/expenses");
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader title="Choose your file" icon={<UploadIcon />} tone="money" />
        <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            <span className="font-medium text-foreground">Easiest:</span> in the GPay app, tap your
            photo → <em>Statements</em>, pick a month and download the PDF.
          </li>
          <li>
            Or Google Takeout: 
<span className="font-medium text-foreground">takeout.google.com</span> → only{" "}
            <em>Google Pay</em> → <span className="font-medium text-foreground">My Activity.html</span>.
            A bank statement CSV works too.
          </li>
        </ol>
        <label className="flex min-h-12 w-fit cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40">
          <input
            type="file"
            accept=".pdf,.html,.htm,.csv,application/pdf,text/html,text/csv"
            aria-label="Choose your export file"
            className="sr-only"
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = ""; // choosing the same file again re-reads it
            }}
          />
          {reading ? "Reading…" : rows ? "Choose another file" : "Choose file"}
        </label>
        <p className="mt-3 text-xs text-muted-foreground">
          🔒 The file is read on this device. Only the payments you import are saved.
        </p>
        <div className="mt-3">
          <ErrorMessage error={error ?? suggest.error ?? matchReceived.error} />
          {check && <CheckLine check={check} />}
        </div>
      </Card>

      {repaid.length > 0 && <Repaid matches={repaid} />}

      {rows && summary && (
        <Card>
          <div className="mb-3">
            <h2 className="font-semibold">
              {rows.length} payment{rows.length === 1 ? "" : "s"} to review
            </h2>
            <p className="text-sm text-muted-foreground">
              {[
                summary.received && `${summary.received} received skipped`,
                summary.failed && `${summary.failed} failed skipped`,
                summary.already && `${summary.already} already added`,
                summary.duplicates &&
                  `${summary.duplicates} possible duplicate${summary.duplicates === 1 ? "" : "s"} unticked`,
              ]
                .filter(Boolean)
                .join(" · ") || "Untick anything you don't want to add."}
            </p>
          </div>

          {rows.length > 0 && (
            <ul aria-label="Payments" className="flex flex-col divide-y divide-border">
              {rows.map((r, i) => (
                <li
                  key={r.ref}
                  aria-label={`${r.payee}, ${formatMoney(r.amount)}, ${friendlyDate(r.date, today)}`}
                  className={r.on ? "flex flex-col gap-3 py-4" : "flex flex-col gap-3 py-4 opacity-60"}
                >
                  <label className="flex min-h-11 items-center gap-3">
                    <input
                      type="checkbox"
                      className="size-5 accent-primary"
                      checked={r.on}
                      onChange={(e) => update(i, { on: e.target.checked })}
                      aria-label={`Add ${r.payee} ${formatMoney(r.amount)}`}
                    />
                    <span className="flex-1">
                      <span className="block font-medium">{r.payee}</span>
                      <span className="text-sm text-muted-foreground">{friendlyDate(r.date, today)}</span>
                    </span>
                    <span className="font-display font-bold">{formatMoney(r.amount)}</span>
                  </label>
                  {r.duplicate && (
                    <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
                      <span aria-hidden>⚠️ </span>
                      Possible duplicate: you already have {r.duplicate.category}
                      {r.duplicate.note ? ` (${r.duplicate.note})` : ""} for {formatMoney(r.amount)} on{" "}
                      {friendlyDate(r.date, today)}
                      {r.duplicate.payee ? `, from ${r.duplicate.payee}` : ""}. Tick it only if it&apos;s a
                      second payment.
                    </p>
                  )}

                  {r.on && (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <SelectField
                            label="Category"
                            value={r.categoryId}
                            onChange={(e) => pickCategory(i, e.target.value)}
                            aria-invalid={showMissing && !r.categoryId}
                          >
                            <option value="">Pick a category</option>
                            {(categories.data ?? []).map((top) => (
                              <optgroup key={top.id} label={top.name}>
                                {(top.children ?? []).map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                                <option value={top.id}>Other {top.name.toLowerCase()}</option>
                              </optgroup>
                            ))}
                          </SelectField>
                          {r.source && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {r.source === "remembered" ? "🧠 Remembered from last time" : "✨ Guessed from the name"}
                            </p>
                          )}
                        </div>
                        <Field
                          label="Note"
                          maxLength={255}
                          value={r.note}
                          onChange={(e) => update(i, { note: e.target.value })}
                        />
                      </div>
                      <SplitSection amount={r.amount} split={r.split} onChange={(split) => update(i, { split })} />
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+5rem)] mt-4 flex flex-col gap-2 bg-card pt-2 md:bottom-0">
            {showMissing && missing > 0 && (
              <p role="alert" className="text-sm text-danger">
                Pick a category for {missing} payment{missing === 1 ? "" : "s"}, or untick them.
              </p>
            )}
            <ErrorMessage error={save.error} />
            <Button
              className="min-h-12 text-base"
              disabled={!picked.length || save.isPending}
              onClick={() => void onImport()}
            >
              {save.isPending
                ? "Adding…"
                : `Import ${picked.length} payment${picked.length === 1 ? "" : "s"}`}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

/** Money received that matches what a friend owed: one tap marks it paid. */
function Repaid({ matches }: { matches: Schemas["ReceivedMatch"][] }) {
  return (
    <Card>
      <h2 className="mb-1 font-semibold">
        <span aria-hidden>🎉 </span>Friends paying you back
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">
        These payments you received match what each friend owed.
      </p>
      <ul className="flex flex-col divide-y divide-border">
        {matches.map((m) => (
          <RepaidRow key={m.ref} match={m} />
        ))}
      </ul>
    </Card>
  );
}

function RepaidRow({ match: m }: { match: Schemas["ReceivedMatch"] }) {
  const mark = useMarkRepaid();
  const amount = formatMoney(m.amount);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
      <span>
        <span className="font-medium">
          {m.friend_name} paid you {amount}
        </span>
        <span className="block text-muted-foreground">
          {m.kind === "claim" ? "They said they paid, and it arrived" : "Matches what they owed"}
        </span>
      </span>
      {mark.isSuccess ? (
        <span className="font-medium text-success">Marked paid ✓</span>
      ) : (
        <Button
          disabled={mark.isPending}
          aria-label={`Mark ${m.friend_name}'s ${amount} as paid`}
          onClick={() => mark.mutate(m)}
        >
          Mark as paid
        </Button>
      )}
      <ErrorMessage error={mark.error} />
    </li>
  );
}

/** The statement prints its own totals; reading them back proves nothing was missed. */
function CheckLine({ check }: { check: StatementCheck }) {
  const ok = check.sent.expected === check.sent.read && check.received.expected === check.received.read;
  if (ok) {
    return (
      <p className="text-sm font-medium text-success">
        ✓ Matches the statement: {formatMoney(check.sent.read)} sent, {formatMoney(check.received.read)} received.
      </p>
    );
  }
  return (
    <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-soft-foreground">
      Read {formatMoney(check.sent.read)} of {formatMoney(check.sent.expected)} sent and{" "}
      {formatMoney(check.received.read)} of {formatMoney(check.received.expected)} received. Some rows
      may be missing; check the list before importing.
    </p>
  );
}
