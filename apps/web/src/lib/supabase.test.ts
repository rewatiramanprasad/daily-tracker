import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("createSupabaseClient", () => {
  it("explains which env vars are missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.resetModules();
    const { createSupabaseClient } = await import("./supabase");
    expect(() => createSupabaseClient()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("creates a client when configured", async () => {
    const { createSupabaseClient } = await import("./supabase");
    expect(createSupabaseClient().auth).toBeDefined();
  });
});
