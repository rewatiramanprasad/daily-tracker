import type { Session } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { ToastProvider } from "@/components/toast";
import { type AuthState, AuthContext } from "@/lib/auth";

export const TEST_TOKEN = "test-token";

/** Undo window in tests: long enough to click Undo, short enough to keep tests fast. */
export const UNDO_MS = 300;

export function fakeAuth(overrides: Partial<AuthState> & { email?: string | null } = {}): AuthState {
  const { email = "raman@test.dev", ...rest } = overrides;
  const session = email
    ? ({ access_token: TEST_TOKEN, user: { id: "u1", email } } as unknown as Session)
    : null;
  return {
    session,
    user: session?.user ?? null,
    loading: false,
    signIn: vi.fn().mockResolvedValue(undefined),
    signUp: vi.fn().mockResolvedValue("signed-in"),
    signOut: vi.fn().mockResolvedValue(undefined),
    getAccessToken: vi.fn().mockResolvedValue(session ? TEST_TOKEN : null),
    ...rest,
  };
}

/** Render with a fake logged-in user (pass `email: null` for logged out) and a fresh query cache. */
export function renderWithProviders(ui: React.ReactElement, auth: AuthState = fakeAuth()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <AuthContext value={auth}>
        <ToastProvider undoMs={UNDO_MS}>{ui}</ToastProvider>
      </AuthContext>
    </QueryClientProvider>,
  );
  return { ...result, user: userEvent.setup(), auth, queryClient };
}
