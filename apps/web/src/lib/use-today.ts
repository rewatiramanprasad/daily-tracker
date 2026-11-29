"use client";

import { useSyncExternalStore } from "react";
import { toISODate } from "@/lib/format";

// Re-check every minute so an open tab rolls over to the new day at midnight.
function subscribe(onChange: () => void) {
  const id = setInterval(onChange, 60_000);
  return () => clearInterval(id);
}

/**
 * Today's local date ("YYYY-MM-DD"), or null while rendering on the server.
 * Never computed during prerendering, so a build date can't leak into the page.
 */
export function useToday(override?: string): string | null {
  const today = useSyncExternalStore(subscribe, () => toISODate(), () => null);
  return override ?? today;
}
