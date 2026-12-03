"use client";

import { useState } from "react";
import { ProteinProgress } from "@/components/protein-progress";
import { PlusIcon, ProteinIcon } from "@/components/icons";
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
import { formatGrams } from "@/lib/format";
import { MEALS } from "@/lib/labels";
import { mealForHour } from "@/lib/meal";
import {
  useRemoveFoodLog,
  useFavorites,
  useFoods,
  useFridge,
  useLogFood,
  useProfile,
  useProteinDay,
  useRecentFoods,
  useToggleFavorite,
  useToggleFridge,
} from "@/lib/queries";
import { useCelebrate } from "@/components/toast";
import { useGoalCelebration } from "@/lib/use-goal-celebration";
import { useToday } from "@/lib/use-today";

/** Waits for the browser's date (see useToday), then renders the page. */
export function ProteinTracker({ date: override }: { date?: string }) {
  const date = useToday(override);
  if (!date) return <Skeleton />;
  return <Tracker date={date} />;
}

function Tracker({ date }: { date: string }) {
  const day = useProteinDay(date);
  const celebrate = useCelebrate();
  useGoalCelebration(
    day.data ? Number(day.data.consumed_g) : undefined,
    day.data?.target_g,
    () => celebrate("Protein goal reached! Great job", "💪"),
  );
  const remove = useRemoveFoodLog(date);
  const favorites = useFavorites();
  const fridge = useFridge();
  const toggleFavorite = useToggleFavorite();
  // Shared by quick add and the form, so switching between them keeps the meal.
  // Only runs in the browser (this component renders after useToday).
  const [meal, setMeal] = useState<Schemas["Meal"]>(() =>
    mealForHour(new Date().getHours()),
  );
  const favoriteIds = new Set((favorites.data ?? []).map((f) => f.food.id));

  if (day.isPending) return <Skeleton />;
  if (day.isError) return <ErrorMessage error={day.error} />;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <ProteinProgress day={day.data} />
      </Card>

      <QuickAdd date={date} meal={meal} favorites={favorites.data ?? []} />

      <FridgeCard date={date} meal={meal} fridge={fridge.data ?? []} />

      <LogFoodForm
        date={date}
        meal={meal}
        onMealChange={setMeal}
        fridge={fridge.data ?? []}
      />

      {day.data.suggestions.length > 0 && (
        <Card>
          <CardHeader title="Suggestions for the rest of today" icon="✨" />
          <ul aria-label="Suggestions" className="flex flex-col gap-2">
            {day.data.suggestions.map((s) => (
              <li
                key={s.food.id}
                className="flex justify-between gap-4 text-sm"
              >
                <span>
                  {s.food.name}{" "}
                  <span className="text-muted-foreground">
                    {s.servings} × {s.food.serving_label}
                  </span>
                  {s.in_fridge && (
                    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                      <span aria-hidden>🧊</span>In fridge
                    </span>
                  )}
                </span>
                <span className="font-medium">{formatGrams(s.protein_g)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader title="Eaten today" icon={<ProteinIcon />} />
        {day.data.logs.length === 0 ? (
          <EmptyState emoji="🍽️" title="Nothing logged yet">
            Tap a Quick add chip or log a food above to start today&apos;s
            protein.
          </EmptyState>
        ) : (
          <ul
            aria-label="Eaten today"
            className="flex flex-col divide-y divide-border"
          >
            {day.data.logs.map((log) => (
              <li key={log.id}>
                <SwipeRow onDelete={() => remove(log)}>
                  <div className="flex items-center justify-between gap-4 py-2 text-sm">
                    <div>
                      <p className="font-medium">{log.food_name}</p>
                      <p className="text-muted-foreground">
                        {MEALS[log.meal]} · {log.quantity_g} g
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="mr-1 font-medium">
                        {formatGrams(log.protein_g)}
                      </span>
                      <Button
                        variant="ghost"
                        aria-label={`Favourite ${log.food_name}`}
                        aria-pressed={favoriteIds.has(log.food_id)}
                        disabled={toggleFavorite.isPending}
                        onClick={() =>
                          toggleFavorite.mutate({
                            foodId: log.food_id,
                            quantityG: log.quantity_g,
                            favorite: !favoriteIds.has(log.food_id),
                          })
                        }
                        className="px-2 text-lg"
                      >
                        <span aria-hidden>
                          {favoriteIds.has(log.food_id) ? "★" : "☆"}
                        </span>
                      </Button>
                      <Button
                        variant="danger"
                        aria-label={`Remove ${log.food_name}`}
                        onClick={() => remove(log)}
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
        <ErrorMessage error={toggleFavorite.error} />
      </Card>
    </div>
  );
}

function LogFoodForm({
  date,
  meal,
  onMealChange,
  fridge,
}: {
  date: string;
  meal: Schemas["Meal"];
  onMealChange: (meal: Schemas["Meal"]) => void;
  fridge: Schemas["FoodOut"][];
}) {
  const profile = useProfile();
  const foods = useFoods(profile.data?.diet_type);
  const log = useLogFood();
  const [foodId, setFoodId] = useState("");
  const [servings, setServings] = useState("1");

  // Fridge foods first (only those this diet allows), so the default pick is one at home.
  const fridgeIds = new Set(fridge.map((f) => f.id));
  const atHome = (foods.data ?? []).filter((f) => fridgeIds.has(f.id));
  const others = (foods.data ?? []).filter((f) => !fridgeIds.has(f.id));
  const list = [...atHome, ...others];
  const selected = list.find((f) => String(f.id) === foodId) ?? list[0];
  const option = (f: Schemas["FoodOut"]) => (
    <option key={f.id} value={f.id}>
      {f.name} ({f.serving_label})
    </option>
  );

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    log.mutate(
      {
        food_id: selected.id,
        quantity_g: Math.round(Number(servings) * selected.serving_g),
        meal,
        logged_on: date,
      },
      { onSuccess: () => setServings("1") },
    );
  }

  return (
    <Card>
      <CardHeader title="Log food" icon={<PlusIcon />} />
      <form
        onSubmit={onSubmit}
        className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end"
      >
        <SelectField
          label="Food"
          value={selected ? String(selected.id) : ""}
          onChange={(e) => setFoodId(e.target.value)}
          disabled={!list.length}
        >
          {atHome.length > 0 ? (
            <>
              <optgroup label="In my fridge">{atHome.map(option)}</optgroup>
              <optgroup label="All foods">{others.map(option)}</optgroup>
            </>
          ) : (
            list.map(option)
          )}
        </SelectField>
        <Field
          label="Servings"
          type="number"
          inputMode="decimal"
          min={0.5}
          step={0.5}
          required
          value={servings}
          onChange={(e) => setServings(e.target.value)}
        />
        <SelectField
          label="Meal"
          value={meal}
          onChange={(e) => onMealChange(e.target.value as Schemas["Meal"])}
        >
          {Object.entries(MEALS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <Button type="submit" disabled={!selected || log.isPending}>
          Add
        </Button>
      </form>
      <div className="mt-3">
        <ErrorMessage error={log.error ?? foods.error} />
      </div>
    </Card>
  );
}

/** One-tap logging: favourites first, then recent foods, each with its usual amount. */
function QuickAdd({
  date,
  meal,
  favorites,
}: {
  date: string;
  meal: Schemas["Meal"];
  favorites: Schemas["FavoriteOut"][];
}) {
  const recent = useRecentFoods();
  const log = useLogFood();
  const favIds = new Set(favorites.map((f) => f.food.id));
  const items = [
    ...favorites.map((f) => ({
      food: f.food,
      grams: f.quantity_g,
      star: true,
    })),
    ...(recent.data ?? [])
      .filter((r) => !favIds.has(r.food.id))
      .map((r) => ({ food: r.food, grams: r.quantity_g, star: false })),
  ];

  return (
    <Card>
      <section aria-labelledby="quick-add-title">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 id="quick-add-title" className="font-bold">
            Quick add
          </h2>
          <span className="text-sm text-muted-foreground">
            for {MEALS[meal].toLowerCase()}
          </span>
        </div>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Foods you log will appear here for one-tap adding. Tap ☆ on a food
            to pin it.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {items.map(({ food, grams, star }) => (
              <li key={food.id}>
                <button
                  type="button"
                  aria-label={`Log ${food.name}, ${grams} g, ${MEALS[meal].toLowerCase()}`}
                  disabled={log.isPending}
                  onClick={() =>
                    log.mutate({
                      food_id: food.id,
                      quantity_g: grams,
                      meal,
                      logged_on: date,
                    })
                  }
                  className="flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-muted px-3 text-sm font-medium hover:border-primary disabled:opacity-50"
                >
                  {star && (
                    <span aria-hidden className="text-warning">
                      ★
                    </span>
                  )}
                  {food.name}
                  <span className="text-muted-foreground">· {grams} g</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2">
          <ErrorMessage error={log.error} />
        </div>
      </section>
    </Card>
  );
}

/** Foods at home. Tap one to log a serving; ✕ when it's finished. Suggestions use these first. */
function FridgeCard({
  date,
  meal,
  fridge,
}: {
  date: string;
  meal: Schemas["Meal"];
  fridge: Schemas["FoodOut"][];
}) {
  const profile = useProfile();
  const foods = useFoods(profile.data?.diet_type);
  const log = useLogFood();
  const toggle = useToggleFridge();
  const [pick, setPick] = useState("");

  const fridgeIds = new Set(fridge.map((f) => f.id));
  const addable = (foods.data ?? []).filter((f) => !fridgeIds.has(f.id));
  const selected = addable.find((f) => String(f.id) === pick) ?? addable[0];
  const mealName = MEALS[meal].toLowerCase();

  function onAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    toggle.mutate(
      { foodId: selected.id, inFridge: true },
      { onSuccess: () => setPick("") },
    );
  }

  return (
    <Card>
      <section aria-labelledby="fridge-title">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 id="fridge-title" className="font-bold">
            <span aria-hidden>🧊 </span>In my fridge
          </h2>
          <span className="text-sm text-muted-foreground">suggested first</span>
        </div>
        {fridge.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Add what you have at home. Suggestions will use it first, so nothing
            goes to waste.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {fridge.map((food) => (
              <li
                key={food.id}
                className="flex items-center rounded-full border border-border bg-muted text-sm font-medium"
              >
                <button
                  type="button"
                  aria-label={`Log ${food.name}, ${food.serving_g} g, ${mealName}`}
                  disabled={log.isPending}
                  onClick={() =>
                    log.mutate({
                      food_id: food.id,
                      quantity_g: food.serving_g,
                      meal,
                      logged_on: date,
                    })
                  }
                  className="flex min-h-11 items-center gap-1.5 rounded-l-full pl-3 pr-1 hover:text-primary disabled:opacity-50"
                >
                  {food.name}
                  <span className="text-muted-foreground">
                    · {food.serving_label}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${food.name} from fridge`}
                  disabled={toggle.isPending}
                  onClick={() =>
                    toggle.mutate({ foodId: food.id, inFridge: false })
                  }
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-r-full text-muted-foreground hover:text-danger disabled:opacity-50"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        {addable.length > 0 && (
          <form
            onSubmit={onAdd}
            className="mt-3 grid grid-cols-[1fr_auto] items-end gap-2"
          >
            <SelectField
              label="Add to fridge"
              value={selected ? String(selected.id) : ""}
              onChange={(e) => setPick(e.target.value)}
            >
              {addable.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </SelectField>
            <Button
              type="submit"
              variant="ghost"
              className="border border-border"
              disabled={!selected || toggle.isPending}
            >
              Add
            </Button>
          </form>
        )}
        <div className="mt-2">
          <ErrorMessage error={log.error ?? toggle.error} />
        </div>
      </section>
    </Card>
  );
}
