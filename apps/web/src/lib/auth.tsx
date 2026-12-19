"use client";

import type { Session, SupabaseClient, User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { getSupabase } from "@/lib/supabase";

export type SignUpResult = "signed-in" | "confirm-email";

export type AuthState = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  /** "confirm-email" when the Supabase project requires email confirmation. */
  /** `next`: the page on this site the confirmation email returns to (default /today). */
  signUp: (email: string, password: string, next?: string) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  /** Fresh access token for API calls (supabase-js refreshes it automatically). */
  getAccessToken: () => Promise<string | null>;
};

export const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({
  children,
  client,
}: {
  children: React.ReactNode;
  client?: SupabaseClient;
}) {
  // Only created in the browser: during server prerendering we just render "loading".
  const [supabase] = useState(() =>
    client ?? (typeof window === "undefined" ? null : getSupabase()),
  );
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setLoading(false);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [supabase]);

  const value = useMemo<AuthState>(() => {
    const auth = () => {
      if (!supabase) throw new Error("Auth is only available in the browser");
      return supabase.auth;
    };
    return {
      session,
      user: session?.user ?? null,
      loading,
      async signIn(email, password) {
        const { error } = await auth().signInWithPassword({ email, password });
        if (error) throw error;
      },
      async signUp(email, password, next = "/today") {
        // The confirmation email links back to the site you signed up on
        // (localhost in dev, Vercel in prod) instead of Supabase's Site URL.
        const { data, error } = await auth().signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}${next}` },
        });
        if (error) throw error;
        return data.session ? "signed-in" : "confirm-email";
      },
      async signOut() {
        await auth().signOut();
      },
      async getAccessToken() {
        if (!supabase) return null;
        const { data } = await supabase.auth.getSession();
        return data.session?.access_token ?? null;
      },
    };
  }, [supabase, session, loading]);

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside <AuthProvider>");
  return auth;
}
