import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

export function createSupabaseClient(): SupabaseClient {
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
}

let browserClient: SupabaseClient | undefined;

/** One shared client in the browser, so every tab component sees the same session. */
export function getSupabase(): SupabaseClient {
  browserClient ??= createSupabaseClient();
  return browserClient;
}
