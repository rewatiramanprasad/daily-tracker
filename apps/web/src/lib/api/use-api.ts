"use client";

import { useMemo } from "react";
import { useAuth } from "@/lib/auth";
import { createApiClient } from "./client";

/** API client that always sends the current user's access token. */
export function useApi() {
  const { getAccessToken } = useAuth();
  return useMemo(() => createApiClient(getAccessToken), [getAccessToken]);
}
