"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Schemas, unwrap } from "@/lib/api/client";
import { useApi } from "@/lib/api/use-api";

export const keys = {
  me: ["me"] as const,
  foods: (diet?: Schemas["DietType"]) => ["foods", diet ?? "all"] as const,
  proteinDay: (date: string) => ["protein-day", date] as const,
};

export function useProfile() {
  const api = useApi();
  return useQuery({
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
      // Weight, goal or diet change the protein target and suggestions.
      qc.invalidateQueries({ queryKey: ["protein-day"] });
    },
  });
}

export function useFoods(diet: Schemas["DietType"] | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: keys.foods(diet),
    queryFn: async () => unwrap(await api.GET("/v1/foods", { params: { query: { diet } } })),
    enabled: diet !== undefined,
    staleTime: Infinity, // the catalogue rarely changes
  });
}

export function useProteinDay(date: string) {
  const api = useApi();
  return useQuery({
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
    onSuccess: (_data, body) => qc.invalidateQueries({ queryKey: keys.proteinDay(body.logged_on) }),
  });
}

export function useDeleteFoodLog(date: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (logId: string) =>
      unwrap(await api.DELETE("/v1/food-logs/{log_id}", { params: { path: { log_id: logId } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.proteinDay(date) }),
  });
}
