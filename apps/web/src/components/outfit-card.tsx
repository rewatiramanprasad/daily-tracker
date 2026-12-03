"use client";

import Link from "next/link";
import { Card, CardHeader, ErrorMessage, SelectField } from "@/components/ui";
import { Skeleton } from "@/components/states";
import type { Schemas } from "@/lib/api/client";
import { signName, ZODIAC_SIGNS } from "@/lib/labels";
import { useOutfit, useUpdateProfile } from "@/lib/queries";

function Swatch({ colour, size = "size-12" }: { colour: Schemas["ColourOut"]; size?: string }) {
  // Decorative: the colour's name is always written next to it.
  return (
    <span
      aria-hidden
      className={`${size} shrink-0 rounded-full border border-border shadow-inner`}
      style={{ backgroundColor: colour.hex }}
    />
  );
}

/** Today's outfit colour from the weekday and zodiac sign (traditional, just for fun). */
export function OutfitCard({ today }: { today: string }) {
  const outfit = useOutfit(today);
  const update = useUpdateProfile();

  return (
    <Card>
      <section aria-labelledby="outfit-title" className="flex flex-col gap-3">
        <CardHeader id="outfit-title" title="Today's colour" icon="👕" tone="money" className="mb-0" />
        {outfit.isPending ? (
          <Skeleton />
        ) : outfit.isError ? (
          <ErrorMessage error={outfit.error} />
        ) : (
          <>
            <div className="flex items-center gap-4">
              <div className="flex -space-x-3">
                <Swatch colour={outfit.data.wear} />
                {outfit.data.accent && <Swatch colour={outfit.data.accent} size="size-8 self-end" />}
              </div>
              <div className="min-w-0">
                <p className="text-lg font-semibold">Wear {outfit.data.wear.name}</p>
                {outfit.data.accent && (
                  <p className="text-sm">with a touch of {outfit.data.accent.name.toLowerCase()}</p>
                )}
                <p className="text-sm text-muted-foreground">
                  {outfit.data.weekday} · {outfit.data.planet}&apos;s day
                </p>
              </div>
            </div>

            {outfit.data.planet_day && (
              <p className="text-sm font-medium">
                <span aria-hidden>✨ </span>Your planet&apos;s day: a good day to stand out.
              </p>
            )}

            {outfit.data.sign ? (
              <p className="text-xs text-muted-foreground">
                For {signName(outfit.data.sign)} ·{" "}
                <Link href="/settings" className="underline">
                  change
                </Link>
              </p>
            ) : (
              <SelectField
                label="Your zodiac sign (to personalise)"
                value=""
                disabled={update.isPending}
                onChange={(e) =>
                  e.target.value &&
                  update.mutate({ zodiac_sign: e.target.value as Schemas["ZodiacSign"] })
                }
              >
                <option value="">Choose…</option>
                {Object.entries(ZODIAC_SIGNS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </SelectField>
            )}
            <ErrorMessage error={update.error} />
            <p className="text-xs text-muted-foreground">
              Traditional weekday and zodiac colours. Just for fun.
            </p>
          </>
        )}
      </section>
    </Card>
  );
}
