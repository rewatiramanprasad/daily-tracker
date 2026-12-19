"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Button, ErrorMessage, Field } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { safeNext } from "@/lib/invite";

export function LoginForm() {
  const auth = useAuth();
  const router = useRouter();
  // After logging in, go back to where the user came from (e.g. an invite link).
  const next = safeNext(useSearchParams()?.get("next"));
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  const [confirmSent, setConfirmSent] = useState(false);

  useEffect(() => {
    if (!auth.loading && auth.user) router.replace(next);
  }, [auth.loading, auth.user, router, next]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      if (mode === "login") {
        await auth.signIn(email, password);
        router.replace(next);
      } else if ((await auth.signUp(email, password, next)) === "confirm-email") {
        setConfirmSent(true);
      } else {
        router.replace(next);
      }
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  if (confirmSent) {
    return (
      <p role="status" className="rounded-lg bg-primary-soft p-4 text-sm">
        Check your email to confirm your account, then come back and log in.
      </p>
    );
  }

  const isLogin = mode === "login";
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {next.startsWith("/join/") && (
        <p className="rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-foreground">
          <span aria-hidden>👋 </span>A friend invited you. Log in or sign up to see what you share.
        </p>
      )}
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <PasswordField
        autoComplete={isLogin ? "current-password" : "new-password"}
        value={password}
        onChange={setPassword}
      />
      <ErrorMessage error={error} />
      <Button type="submit" disabled={pending}>
        {isLogin ? "Log in" : "Sign up"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        onClick={() => {
          setMode(isLogin ? "signup" : "login");
          setError(null);
        }}
      >
        {isLogin ? "New here? Create an account" : "Already have an account? Log in"}
      </Button>
    </form>
  );
}

/** Password input with a Show/Hide button (helps on phone keyboards). */
function PasswordField({
  autoComplete,
  value,
  onChange,
}: {
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        Password
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          minLength={6}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-border-strong bg-card py-2 pr-20 pl-3 text-base focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:outline-none sm:text-sm"
        />
        <button
          type="button"
          aria-label="Show password"
          aria-pressed={visible}
          aria-controls={id}
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-1 right-1 min-w-16 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary-soft"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}
