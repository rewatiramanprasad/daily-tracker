"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Schemas, unwrap } from "@/lib/api/client";
import { useApi } from "@/lib/api/use-api";

export const keys = {
  me: ["me"] as const,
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
