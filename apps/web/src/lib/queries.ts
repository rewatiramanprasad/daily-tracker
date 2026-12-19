"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Schemas, unwrap } from "@/lib/api/client";
import { useApi } from "@/lib/api/use-api";
import { useAuth } from "@/lib/auth";
import { useUndo } from "@/components/toast";

export const keys = {
  me: ["me"] as const,
  foods: (diet?: Schemas["DietType"]) => ["foods", diet ?? "all"] as const,
  proteinDay: (date: string) => ["protein-day", date] as const,
  categories: ["categories"] as const,
  expenses: (from: string, to: string) => ["expenses", from, to] as const,
  calendar: (year: number, month: number) => ["calendar", year, month] as const,
  recentFoods: ["recent-foods"] as const,
  favorites: ["favorites"] as const,
  fridge: ["fridge"] as const,
  habits: (date: string) => ["habits", date] as const,
  outfit: (date: string) => ["outfit", date] as const,
  friends: ["friends"] as const,
  invite: (token: string) => ["invite", token] as const,
  statement: (friendId: string, from: string, to: string) =>
    ["statement", friendId, from, to] as const,
  budgets: ["budgets"] as const,
  budgetStatus: (year: number, month: number) => ["budget-status", year, month] as const,
};

/** Queries only run once we know who is signed in, so no request goes out without a token. */
function useSignedIn() {
  const { user, loading } = useAuth();
  return !loading && user !== null;
}

export function useProfile() {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    enabled: signedIn,
    queryKey: keys.me,
    queryFn: async () => unwrap(await api.GET("/v1/me")),
  });
}

export function useUpdateProfile() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Schemas["ProfileUpdate"]) =>
      unwrap(await api.PATCH("/v1/me", { body })),
    onSuccess: (data) => {
      qc.setQueryData(keys.me, data);
      // Weight, goal or diet change the protein target and suggestions; the sign, the outfit.
      qc.invalidateQueries({ queryKey: ["protein-day"] });
      qc.invalidateQueries({ queryKey: ["outfit"] });
    },
  });
}

export function useFoods(diet: Schemas["DietType"] | undefined) {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.foods(diet),
    queryFn: async () => unwrap(await api.GET("/v1/foods", { params: { query: { diet } } })),
    enabled: signedIn && diet !== undefined,
    staleTime: Infinity, // the catalogue rarely changes
  });
}

export function useProteinDay(date: string) {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    enabled: signedIn,
    queryKey: keys.proteinDay(date),
    queryFn: async () =>
      unwrap(await api.GET("/v1/protein/day", { params: { query: { date } } })),
  });
}

export function useLogFood() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Schemas["FoodLogCreate"]) =>
      unwrap(await api.POST("/v1/food-logs", { body })),
    onSuccess: (_data, body) => {
      qc.invalidateQueries({ queryKey: keys.proteinDay(body.logged_on) });
      qc.invalidateQueries({ queryKey: ["calendar"] });
      qc.invalidateQueries({ queryKey: keys.recentFoods });
    },
  });
}

export function useDeleteFoodLog(date: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (logId: string) =>
      unwrap(await api.DELETE("/v1/food-logs/{log_id}", { params: { path: { log_id: logId } } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.proteinDay(date) });
      qc.invalidateQueries({ queryKey: ["calendar"] });
    },
  });
}

export function useCategories() {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    enabled: signedIn,
    queryKey: keys.categories,
    queryFn: async () => unwrap(await api.GET("/v1/categories")),
  });
}

/** id → "Food › Lunch" (or just "Food" for a top-level category). */
export function categoryLabels(tree: Schemas["CategoryOut"][]): Map<string, string> {
  const labels = new Map<string, string>();
  for (const top of tree) {
    labels.set(top.id, top.name);
    for (const child of top.children ?? []) labels.set(child.id, `${top.name} › ${child.name}`);
  }
  return labels;
}

export function useExpenses(from: string, to: string) {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    enabled: signedIn,
    queryKey: keys.expenses(from, to),
    queryFn: async () =>
      unwrap(await api.GET("/v1/expenses", { params: { query: { from, to } } })),
  });
}

/** Any expense change makes lists and summaries stale. */
function invalidateMoney(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["expenses"] });
  qc.invalidateQueries({ queryKey: ["summary"] });
  qc.invalidateQueries({ queryKey: ["calendar"] });
  qc.invalidateQueries({ queryKey: ["budget-status"] });
  qc.invalidateQueries({ queryKey: keys.friends });
  qc.invalidateQueries({ queryKey: ["statement"] });
}

export function useAddExpense() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Schemas["ExpenseCreate"]) =>
      unwrap(await api.POST("/v1/expenses", { body })),
    onSuccess: () => invalidateMoney(qc),
  });
}

/** Money received in an export that pays back a friend (by name and exact amount). */
export function useMatchReceived() {
  const api = useApi();
  return useMutation({
    mutationFn: async (items: Schemas["ReceivedItem"][]) =>
      unwrap(await api.POST("/v1/imports/received", { body: { items } })),
  });
}

/** Mark a matched repayment paid: confirm their claim, or settle what they owed up to that day. */
export function useMarkRepaid() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (m: Schemas["ReceivedMatch"]) => {
      const path = { friend_id: m.friend_id };
      return m.kind === "claim"
        ? unwrap(await api.POST("/v1/friends/{friend_id}/claim/confirm", { params: { path } }))
        : unwrap(
            await api.POST("/v1/friends/{friend_id}/settle", {
              params: { path, query: { from: "2000-01-01", to: m.up_to } },
            }),
          );
    },
    onSuccess: () => invalidateSplits(qc),
  });
}

/** Starting category / note for each payment in an export, and which are already expenses. */
export function useSuggestImports() {
  const api = useApi();
  return useMutation({
    mutationFn: async (items: Schemas["SuggestItem"][]) =>
      unwrap(await api.POST("/v1/imports/suggest", { body: { items } })),
  });
}

/** Adds the picked payments as expenses (the API skips ones already imported). */
export function useImportPayments() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (items: Schemas["ImportItem"][]) =>
      unwrap(await api.POST("/v1/imports", { body: { items } })),
    onSuccess: () => invalidateMoney(qc),
  });
}

export function useDeleteExpense() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (expenseId: string) =>
      unwrap(
        await api.DELETE("/v1/expenses/{expense_id}", {
          params: { path: { expense_id: expenseId } },
        }),
      ),
    onSuccess: () => invalidateMoney(qc),
  });
}

export function useMonthlySummary(year: number, month: number) {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    enabled: signedIn,
    queryKey: ["summary", "monthly", year, month],
    queryFn: async () =>
      unwrap(
        await api.GET("/v1/expenses/summary/monthly", { params: { query: { year, month } } }),
      ),
  });
}

export function useYearlySummary(year: number, enabled = true) {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: ["summary", "yearly", year],
    queryFn: async () =>
      unwrap(await api.GET("/v1/expenses/summary/yearly", { params: { query: { year } } })),
    enabled: signedIn && enabled,
  });
}

export function useCalendar(year: number, month: number) {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.calendar(year, month),
    queryFn: async () =>
      unwrap(await api.GET("/v1/calendar", { params: { query: { year, month } } })),
    enabled: signedIn,
    placeholderData: (previous) => previous, // keep the old grid while the next month loads
  });
}

export function useRecentFoods() {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.recentFoods,
    queryFn: async () => unwrap(await api.GET("/v1/foods/recent")),
    enabled: signedIn,
  });
}

export function useFavorites() {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.favorites,
    queryFn: async () => unwrap(await api.GET("/v1/favorites")),
    enabled: signedIn,
  });
}

export function useToggleFavorite() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { foodId: number; quantityG: number; favorite: boolean }) => {
      const path = { params: { path: { food_id: v.foodId } } };
      return v.favorite
        ? unwrap(await api.PUT("/v1/favorites/{food_id}", { ...path, body: { quantity_g: v.quantityG } }))
        : unwrap(await api.DELETE("/v1/favorites/{food_id}", path));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.favorites }),
  });
}

export function useFridge() {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.fridge,
    queryFn: async () => unwrap(await api.GET("/v1/fridge")),
    enabled: signedIn,
  });
}

/** Put a food in the fridge or take it out. Suggestions change, so they refresh too. */
export function useToggleFridge() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { foodId: number; inFridge: boolean }) => {
      const path = { params: { path: { food_id: v.foodId } } };
      return v.inFridge
        ? unwrap(await api.PUT("/v1/fridge/{food_id}", path))
        : unwrap(await api.DELETE("/v1/fridge/{food_id}", path));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.fridge });
      qc.invalidateQueries({ queryKey: ["protein-day"] });
    },
  });
}

/** People you've split with, for name suggestions. */
export function useFriends() {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.friends,
    queryFn: async () => unwrap(await api.GET("/v1/friends")),
    enabled: signedIn,
  });
}

/** What one friend owes between two dates (inclusive). */
export function useFriendStatement(friendId: string | undefined, from: string, to: string) {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.statement(friendId ?? "", from, to),
    queryFn: async () =>
      unwrap(
        await api.GET("/v1/friends/{friend_id}/statement", {
          params: { path: { friend_id: friendId! }, query: { from, to } },
        }),
      ),
    enabled: signedIn && !!friendId,
  });
}

/** Who sent this invite and what you owe them (before accepting). */
export function useInvite(token: string) {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.invite(token),
    queryFn: async () =>
      unwrap(await api.GET("/v1/invites/{token}", { params: { path: { token } } })),
    enabled: signedIn,
    retry: false,
  });
}

/** Connect to the inviter, optionally reusing a friend you already track for them. */
export function useAcceptInvite(token: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (friendId: string | null) =>
      unwrap(
        await api.POST("/v1/invites/{token}/accept", {
          params: { path: { token } },
          body: friendId ? { friend_id: friendId } : {},
        }),
      ),
    onSuccess: () => invalidateSplits(qc),
  });
}

/** A fresh one-time invite link for a friend (replaces any older one). */
export function useCreateInvite() {
  const api = useApi();
  return useMutation({
    mutationFn: async (friendId: string) =>
      unwrap(
        await api.POST("/v1/friends/{friend_id}/invite", {
          params: { path: { friend_id: friendId } },
        }),
      ),
  });
}

/** Stop sharing splits with a connected friend; both keep their own history. */
export function useDisconnectFriend() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (friendId: string) =>
      unwrap(
        await api.DELETE("/v1/friends/{friend_id}/link", {
          params: { path: { friend_id: friendId } },
        }),
      ),
    onSuccess: () => invalidateSplits(qc),
  });
}

/** "I've paid" a connected friend for what's owed in the period (they confirm it). */
export function useClaimPaid() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { friendId: string; from: string; to: string; utr?: string }) =>
      unwrap(
        await api.POST("/v1/friends/{friend_id}/claim", {
          params: { path: { friend_id: v.friendId }, query: { from: v.from, to: v.to } },
          body: v.utr ? { utr: v.utr } : {},
        }),
      ),
    onSuccess: () => invalidateSplits(qc),
  });
}

/** You got the money a friend says they paid (confirm), or you didn't (reject). */
export function useAnswerClaim() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { friendId: string; confirm: boolean }) => {
      const opts = { params: { path: { friend_id: v.friendId } } };
      return v.confirm
        ? unwrap(await api.POST("/v1/friends/{friend_id}/claim/confirm", opts))
        : unwrap(await api.POST("/v1/friends/{friend_id}/claim/reject", opts));
    },
    onSuccess: () => invalidateSplits(qc),
  });
}

/** After paying back, the statement, friend totals and expense list all change. */
function invalidateSplits(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["statement"] });
  qc.invalidateQueries({ queryKey: keys.friends });
  qc.invalidateQueries({ queryKey: ["expenses"] });
}

export function useSetSharePaid() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { splitId: string; paid: boolean }) =>
      unwrap(
        await api.PUT("/v1/splits/{split_id}/paid", {
          params: { path: { split_id: v.splitId } },
          body: { paid: v.paid },
        }),
      ),
    onSuccess: () => invalidateSplits(qc),
  });
}

/** Mark every unpaid share of a friend in the period as paid. */
export function useSettleUp() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { friendId: string; from: string; to: string }) =>
      unwrap(
        await api.POST("/v1/friends/{friend_id}/settle", {
          params: { path: { friend_id: v.friendId }, query: { from: v.from, to: v.to } },
        }),
      ),
    onSuccess: () => invalidateSplits(qc),
  });
}

export function useHabits(date: string) {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.habits(date),
    queryFn: async () => unwrap(await api.GET("/v1/habits", { params: { query: { date } } })),
    enabled: signedIn,
  });
}

export function useCreateHabit() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Schemas["HabitIn"]) => unwrap(await api.POST("/v1/habits", { body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["habits"] }),
  });
}

export function useDeleteHabit() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (habitId: string) =>
      unwrap(await api.DELETE("/v1/habits/{habit_id}", { params: { path: { habit_id: habitId } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["habits"] }),
  });
}

/**
 * Set a habit's count for a day. The screen updates at once (optimistic), so tapping +
 * twice quickly sends 6 then 7, not 6 twice. The server's reply then fills in streaks.
 */
export function useSetHabitCount(date: string) {
  const api = useApi();
  const qc = useQueryClient();
  const key = keys.habits(date);
  const patch = (id: string, change: (h: Schemas["HabitDay"]) => Schemas["HabitDay"]) =>
    qc.setQueryData<Schemas["HabitDay"][]>(key, (old) =>
      old?.map((h) => (h.id === id ? change(h) : h)),
    );
  return useMutation({
    mutationFn: async (v: { habitId: string; count: number }) =>
      unwrap(
        await api.PUT("/v1/habits/{habit_id}/days/{on}", {
          params: { path: { habit_id: v.habitId, on: date } },
          body: { count: v.count },
        }),
      ),
    onMutate: ({ habitId, count }) =>
      patch(habitId, (h) => ({ ...h, count, done: count >= h.target })),
    // A slower reply to an earlier tap must not undo a newer optimistic count.
    onSuccess: (saved) => patch(saved.id, (h) => (h.count === saved.count ? saved : h)),
    onError: () => qc.invalidateQueries({ queryKey: key }),
  });
}

export function useOutfit(date: string) {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.outfit(date),
    queryFn: async () => unwrap(await api.GET("/v1/outfit", { params: { query: { date } } })),
    enabled: signedIn,
  });
}

export function useBudgets() {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.budgets,
    queryFn: async () => unwrap(await api.GET("/v1/budgets")),
    enabled: signedIn,
  });
}

export function useBudgetStatus(year: number, month: number) {
  const api = useApi();
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.budgetStatus(year, month),
    queryFn: async () =>
      unwrap(await api.GET("/v1/budgets/status", { params: { query: { year, month } } })),
    enabled: signedIn,
  });
}

export function useSetBudget() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { categoryId: string; amount: string | null }) => {
      const path = { params: { path: { category_id: v.categoryId } } };
      return v.amount === null
        ? unwrap(await api.DELETE("/v1/budgets/{category_id}", path))
        : unwrap(await api.PUT("/v1/budgets/{category_id}", { ...path, body: { amount: v.amount } }));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.budgets });
      qc.invalidateQueries({ queryKey: ["budget-status"] });
    },
  });
}

/*
 * Deletes with Undo: the item disappears at once and the real DELETE is sent
 * after the Undo window (see ToastProvider). Undo refetches, which brings it back.
 */

export function useRemoveExpense() {
  const del = useDeleteExpense();
  const qc = useQueryClient();
  const undo = useUndo();
  return (expense: Schemas["ExpenseOut"], label = "Expense") =>
    undo({
      message: `${label} deleted`,
      hide: () =>
        qc.setQueriesData<Schemas["ExpenseOut"][]>({ queryKey: ["expenses"] }, (old) =>
          old?.filter((e) => e.id !== expense.id),
        ),
      restore: () => qc.invalidateQueries({ queryKey: ["expenses"] }),
      commit: () => del.mutate(expense.id),
    });
}

export function useRemoveFoodLog(date: string) {
  const del = useDeleteFoodLog(date);
  const qc = useQueryClient();
  const undo = useUndo();
  return (log: Schemas["FoodLogOut"]) =>
    undo({
      message: `${log.food_name} removed`,
      hide: () =>
        qc.setQueryData<Schemas["ProteinDay"]>(keys.proteinDay(date), (day) => {
          if (!day) return day;
          const consumed = Number(day.consumed_g) - Number(log.protein_g);
          return {
            ...day,
            logs: day.logs.filter((l) => l.id !== log.id),
            consumed_g: String(consumed),
            remaining_g: day.target_g === null ? day.remaining_g : String(Math.max(0, day.target_g - consumed)),
          };
        }),
      restore: () => qc.invalidateQueries({ queryKey: keys.proteinDay(date) }),
      commit: () => del.mutate(log.id),
    });
}

export function useRemoveHabit() {
  const del = useDeleteHabit();
  const qc = useQueryClient();
  const undo = useUndo();
  return (habit: { id: string; name: string }) =>
    undo({
      message: `${habit.name} deleted`,
      hide: () =>
        qc.setQueriesData<Schemas["HabitDay"][]>({ queryKey: ["habits"] }, (old) =>
          old?.filter((h) => h.id !== habit.id),
        ),
      restore: () => qc.invalidateQueries({ queryKey: ["habits"] }),
      commit: () => del.mutate(habit.id),
    });
}
