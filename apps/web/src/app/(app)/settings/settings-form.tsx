"use client";

import { useState } from "react";
import { Button, ErrorMessage, Field, SelectField } from "@/components/ui";
import { Skeleton } from "@/components/states";
import type { Schemas } from "@/lib/api/client";
import { DIETS, PROTEIN_GOALS, ZODIAC_SIGNS } from "@/lib/labels";
import { useProfile, useUpdateProfile } from "@/lib/queries";

export function SettingsForm() {
  const profile = useProfile();
  if (profile.isPending) return <Skeleton />;
  if (profile.isError) return <ErrorMessage error={profile.error} />;
  return <ProfileFields initial={profile.data} />;
}

function ProfileFields({ initial }: { initial: Schemas["ProfileOut"] }) {
  const update = useUpdateProfile();
  const [name, setName] = useState(initial.display_name ?? "");
  const [weight, setWeight] = useState(initial.weight_kg ? String(Number(initial.weight_kg)) : "");
  const [goal, setGoal] = useState(initial.protein_goal);
  const [diet, setDiet] = useState(initial.diet_type);
  const [sign, setSign] = useState(initial.zodiac_sign ?? "");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    update.mutate({
      display_name: name.trim() || null,
      weight_kg: weight ? Number(weight) : null,
      protein_goal: goal,
      diet_type: diet,
      zodiac_sign: (sign || null) as Schemas["ZodiacSign"] | null,
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-md flex-col gap-4">
      <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
      <Field
        label="Weight (kg)"
        type="number"
        inputMode="decimal"
        step="0.1"
        min={21}
        max={399}
        value={weight}
        onChange={(e) => setWeight(e.target.value)}
      />
      <SelectField
        label="Protein goal"
        value={goal}
        onChange={(e) => setGoal(e.target.value as Schemas["ProteinGoal"])}
      >
        {Object.entries(PROTEIN_GOALS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Diet"
        value={diet}
        onChange={(e) => setDiet(e.target.value as Schemas["DietType"])}
      >
        {Object.entries(DIETS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <SelectField label="Zodiac sign" value={sign} onChange={(e) => setSign(e.target.value)}>
        <option value="">Not set</option>
        {Object.entries(ZODIAC_SIGNS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <ErrorMessage error={update.error} />
      {update.isSuccess && (
        <p role="status" className="text-sm text-primary">
          Saved
        </p>
      )}
      <div>
        <Button type="submit" disabled={update.isPending}>
          Save
        </Button>
      </div>
    </form>
  );
}
