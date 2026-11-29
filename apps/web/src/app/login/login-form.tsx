"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, ErrorMessage, Field } from "@/components/ui";
import { useAuth } from "@/lib/auth";

export function LoginForm() {
  const auth = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  const [confirmSent, setConfirmSent] = useState(false);

  useEffect(() => {
    if (!auth.loading && auth.user) router.replace("/today");
  }, [auth.loading, auth.user, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      if (mode === "login") {
        await auth.signIn(email, password);
        router.replace("/today");
      } else if ((await auth.signUp(email, password)) === "confirm-email") {
        setConfirmSent(true);
      } else {
        router.replace("/today");
      }
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  if (confirmSent) {
    return (
      <p role="status" className="rounded-lg bg-emerald-50 p-4 text-sm dark:bg-emerald-950">
        Check your email to confirm your account, then come back and log in.
      </p>
    );
  }

  const isLogin = mode === "login";
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Field
        label="Password"
        type="password"
        autoComplete={isLogin ? "current-password" : "new-password"}
        required
        minLength={6}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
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
