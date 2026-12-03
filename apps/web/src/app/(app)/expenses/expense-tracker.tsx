"use client";

import { useId, useMemo, useState } from "react";
import { PlusIcon } from "@/components/icons";
import {
  Button,
  Card,
  CardHeader,
  ErrorMessage,
  Field,
  SelectField,
} from "@/components/ui";
import { EmptyState, Skeleton } from "@/components/states";
import { SwipeRow } from "@/components/swipe-row";
import type { Schemas } from "@/lib/api/client";
import {
  formatMoney,
  friendlyDate,
  monthLabel,
  monthRange,
} from "@/lib/format";
import { PAYMENT_MODES } from "@/lib/labels";
import { equalShares } from "@/lib/split";
import {
  categoryLabels,
  useAddExpense,
  useCategories,
  useRemoveExpense,
  useExpenses,
  useFriends,
} from "@/lib/queries";
import { useToday } from "@/lib/use-today";

/** Waits for the browser's date (see useToday), then renders the page. */
export function ExpenseTracker({ today: override }: { today?: string }) {
  const today = useToday(override);
  if (!today) return <Skeleton />;
  return <Tracker today={today} />;
}

function Tracker({ today }: { today: string }) {
  const [thisYear, thisMonth] = today.split("-").map(Number);
  const [{ year, month }, setYm] = useState({
    year: thisYear,
    month: thisMonth,
  });
  const { from, to } = monthRange(year, month);
  const isCurrentMonth = year === thisYear && month === thisMonth;

  const categories = useCategories();
  const expenses = useExpenses(from, to);
  const remove = useRemoveExpense();
  const labels = useMemo(
    () => categoryLabels(categories.data ?? []),
    [categories.data],
  );
  const total = (expenses.data ?? []).reduce(
    (sum, e) => sum + Number(e.amount),
    0,
  );

  function shift(delta: number) {
    const d = new Date(year, month - 1 + delta, 1);
    setYm({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }

  return (
    <div className="flex flex-col gap-6">
      <AddExpenseForm today={today} categories={categories.data ?? []} />

      <Card>
        <div className="mb-4 flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            aria-label="Previous month"
            onClick={() => shift(-1)}
          >
            ←
          </Button>
          <div className="text-center">
            <h2 className="font-semibold">{monthLabel(year, month)}</h2>
            <p className="text-sm text-muted-foreground">
              {formatMoney(total)}
            </p>
          </div>
          <Button
            variant="ghost"
            aria-label="Next month"
            disabled={isCurrentMonth}
            onClick={() => shift(1)}
          >
            →
          </Button>
        </div>

        {expenses.isPending ? (
          <Skeleton />
        ) : expenses.isError ? (
          <ErrorMessage error={expenses.error} />
        ) : expenses.data.length === 0 ? (
          <EmptyState emoji="🧾" title="No expenses this month">
            Add what you spend above and it shows up here, sorted by day.
          </EmptyState>
        ) : (
          <ul
            aria-label="Expenses"
            className="flex flex-col divide-y divide-border"
          >
            {expenses.data.map((e) => (
              <li key={e.id}>
                <SwipeRow onDelete={() => remove(e)}>
                  <div className="flex items-center justify-between gap-4 py-2 text-sm">
                    <div>
                      <p className="font-medium">
                        {labels.get(e.category_id) ?? "Unknown category"}
                      </p>
                      <p className="text-muted-foreground">
                        {friendlyDate(e.spent_on, today)} ·{" "}
                        {PAYMENT_MODES[e.payment_mode]}
                        {e.note ? ` · ${e.note}` : ""}
                      </p>
                      {e.splits.length > 0 && (
                        <p className="text-muted-foreground">
                          <span aria-hidden>👥 </span>
                          {e.splits
                            .map((s) =>
                              s.paid
                                ? `${s.friend_name} paid ${formatMoney(s.amount)} ✓`
                                : `${s.friend_name} owes ${formatMoney(s.amount)}`,
                            )
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">
                        {formatMoney(e.amount)}
                      </span>
                      <Button
                        variant="danger"
                        aria-label={`Delete ${formatMoney(e.amount)} expense`}
                        onClick={() => remove(e)}
                      >
                        ✕
                      </Button>
                    </div>
                  </div>
                </SwipeRow>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function AddExpenseForm({
  today,
  categories,
}: {
  today: string;
  categories: Schemas["CategoryOut"][];
}) {
  const add = useAddExpense();
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [spentOn, setSpentOn] = useState(today);
  const [mode, setMode] = useState<Schemas["PaymentMode"]>("upi");
  const [note, setNote] = useState("");
  const [split, setSplit] = useState<SplitState>(NO_SPLIT);

  const selected =
    categoryId || categories[0]?.children?.[0]?.id || categories[0]?.id || "";

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    add.mutate(
      {
        category_id: selected,
        amount,
        spent_on: spentOn,
        payment_mode: mode,
        note: note.trim() || null,
        splits: split.on ? sharesFor(split, amount) : [],
      },
      {
        onSuccess: () => {
          setAmount("");
          setNote("");
          setSplit(NO_SPLIT);
        },
      },
    );
  }

  return (
    <Card>
      <CardHeader title="Add expense" icon={<PlusIcon />} tone="money" />
      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label="Category"
          value={selected}
          onChange={(e) => setCategoryId(e.target.value)}
          disabled={!categories.length}
        >
          {categories.map((top) => (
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
        <Field
          label="Amount (₹)"
          type="number"
          inputMode="decimal"
          min="0.01"
          step="0.01"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <Field
          label="Date"
          type="date"
          required
          max={today}
          value={spentOn}
          onChange={(e) => setSpentOn(e.target.value)}
        />
        <SelectField
          label="Paid by"
          value={mode}
          onChange={(e) => setMode(e.target.value as Schemas["PaymentMode"])}
        >
          {Object.entries(PAYMENT_MODES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <div className="sm:col-span-2">
          <Field
            label="Note (optional)"
            maxLength={255}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <SplitSection amount={amount} split={split} onChange={setSplit} />
        </div>
        <ErrorMessage error={add.error} />
        <div className="sm:col-span-2">
          <Button type="submit" disabled={!selected || add.isPending}>
            Add expense
          </Button>
        </div>
      </form>
    </Card>
  );
}

type SplitState = {
  on: boolean;
  includeMe: boolean;
  friends: { name: string; custom?: string }[]; // custom = share typed by hand
};

const NO_SPLIT: SplitState = { on: false, includeMe: true, friends: [] };

/** Each friend's share: what was typed, otherwise an equal part. */
function sharesFor(split: SplitState, amount: string) {
  const equal = equalShares(amount, split.friends.length, split.includeMe);
  return split.friends.map((f, i) => ({
    friend_name: f.name,
    amount: f.custom ?? equal[i],
  }));
}

/** "I paid for friends": pick names (old ones are suggested) and how much each owes. */
function SplitSection({
  amount,
  split,
  onChange,
}: {
  amount: string;
  split: SplitState;
  onChange: (s: SplitState) => void;
}) {
  const friends = useFriends();
  const listId = useId();
  const [name, setName] = useState("");
  const shares = sharesFor(split, amount);
  const myPart =
    (Number(amount) || 0) -
    shares.reduce((sum, s) => sum + Number(s.amount || 0), 0);

  function addFriend() {
    const typed = name.split(/\s+/).filter(Boolean).join(" ");
    if (!typed) return;
    const key = typed.toLowerCase();
    // Reuse the saved spelling, so "rahul" and "Rahul" stay one person.
    const known = friends.data?.find((f) => f.name.toLowerCase() === key)?.name;
    if (!split.friends.some((f) => f.name.toLowerCase() === key)) {
      onChange({
        ...split,
        friends: [...split.friends, { name: known ?? typed }],
      });
    }
    setName("");
  }

  function update(i: number, custom: string | undefined) {
    onChange({
      ...split,
      friends: split.friends.map((f, j) => (j === i ? { ...f, custom } : f)),
    });
  }

  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-3">
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          className="size-5 accent-primary"
          checked={split.on}
          onChange={(e) => onChange({ ...split, on: e.target.checked })}
        />
        Split with friends{" "}
        <span className="font-normal text-muted-foreground">
          (I paid for them)
        </span>
      </label>

      {split.on && (
        <>
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <Field
              label="Friend's name"
              list={listId}
              maxLength={50}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addFriend();
                }
              }}
            />
            <datalist id={listId}>
              {(friends.data ?? []).map((f) => (
                <option key={f.id} value={f.name} />
              ))}
            </datalist>
            <Button
              type="button"
              variant="ghost"
              className="border border-border"
              onClick={addFriend}
            >
              Add friend
            </Button>
          </div>

          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={split.includeMe}
              onChange={(e) =>
                onChange({
                  ...split,
                  includeMe: e.target.checked,
                  friends: split.friends.map((f) => ({ name: f.name })), // re-split equally
                })
              }
            />
            Include me in the split
          </label>

          {split.friends.length > 0 && (
            <ul aria-label="Split with" className="flex flex-col gap-2">
              {split.friends.map((f, i) => (
                <li
                  key={f.name}
                  className="grid grid-cols-[1fr_auto] items-end gap-2"
                >
                  <Field
                    label={`${f.name}'s share (₹)`}
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    required
                    value={shares[i].amount}
                    onChange={(e) => update(i, e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="danger"
                    aria-label={`Remove ${f.name}`}
                    onClick={() =>
                      onChange({
                        ...split,
                        friends: split.friends.filter((_, j) => j !== i),
                      })
                    }
                  >
                    ✕
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {split.friends.length > 0 && (
            <p
              className={
                myPart < 0
                  ? "text-sm text-danger"
                  : "text-sm text-muted-foreground"
              }
            >
              {myPart < 0
                ? "Shares add up to more than the amount."
                : `Your part: ${formatMoney(myPart)}`}
            </p>
          )}
        </>
      )}
    </fieldset>
  );
}
