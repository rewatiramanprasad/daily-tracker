import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { Suspense } from "react";
import { Skeleton } from "@/components/states";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in · Daily Tracker" };

const POINTS = ["🥗 Hit your protein goal", "💸 Track every rupee", "💧 Build daily streaks"];

export default function LoginPage() {
  return (
    <main className="flex flex-1 flex-col md:grid md:grid-cols-2">
      {/* Brand panel: a short band on phones, the left half on wide screens. */}
      <section className="relative overflow-hidden bg-linear-to-br from-hero-from to-hero-to px-6 pt-10 pb-16 text-hero-foreground md:flex md:flex-col md:justify-center md:px-12">
        <span aria-hidden className="pointer-events-none absolute -top-20 -right-16 size-64 rounded-full bg-white/10 blur-2xl" />
        <span aria-hidden className="pointer-events-none absolute -bottom-24 -left-16 size-56 rounded-full bg-white/10 blur-2xl" />
        <Link href="/" className="relative flex w-fit items-center gap-2 font-display text-lg font-extrabold">
          <Logo size={36} decorative tone="light" className="shadow-md shadow-black/15 rounded-[9px]" />
          Daily Tracker
        </Link>
        <p className="relative mt-6 max-w-sm font-display text-2xl font-extrabold md:text-4xl">
          Your day, on track.
        </p>
        <ul className="relative mt-4 hidden flex-col gap-2 text-base opacity-95 md:flex">
          {POINTS.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </section>

      <div className="relative -mt-8 flex flex-1 items-start justify-center px-4 pb-12 md:mt-0 md:items-center">
        <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-6 shadow-xl shadow-black/5 md:border-0 md:bg-transparent md:shadow-none">
          <h1 className="mb-5 text-2xl font-extrabold">Welcome</h1>
          {/* Reads ?next= from the URL, so it renders in the browser. */}
          <Suspense fallback={<Skeleton />}>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
