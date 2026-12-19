"use client";

import { useId, useState } from "react";
import { Button, Field } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { useFriends } from "@/lib/queries";
import { equalShares } from "@/lib/split";

export type SplitState = {
  on: boolean;
  includeMe: boolean;
  friends: { name: string; custom?: string }[]; // custom = share typed by hand
};

export const NO_SPLIT: SplitState = { on: false, includeMe: true, friends: [] };

/** Each friend's share: what was typed, otherwise an equal part. */
export function sharesFor(split: SplitState, amount: string) {
  const equal = equalShares(amount, split.friends.length, split.includeMe);
  return split.friends.map((f, i) => ({
    friend_name: f.name,
    amount: f.custom ?? equal[i],
  }));
}

/** "I paid for friends": pick names (old ones are suggested) and how much each owes. */
export function SplitSection({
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
