import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in · Daily Tracker" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <Logo size={48} />
      <h1 className="text-2xl font-bold">Welcome</h1>
      <LoginForm />
    </main>
  );
}
