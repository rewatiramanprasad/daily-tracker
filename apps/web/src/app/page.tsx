import Link from "next/link";
import { Logo } from "@/components/logo";

const features = [
  {
    title: "Protein planner",
    body: "Hit your daily target with Indian food combos that fit your diet: veg, vegan, egg or non-veg.",
  },
  {
    title: "Expense tracker",
    body: "From breakfast to rent, see where every rupee goes, by category, month and year.",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-12 px-6 py-20">
      <section className="flex flex-col gap-6">
        <Logo size={56} />
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Daily Tracker</h1>
        <p className="max-w-xl text-lg text-muted-foreground">
          One place to plan what you eat and track what you spend, every single day.
        </p>
        <div>
          <Link
            href="/login"
            className="inline-block rounded-lg bg-primary px-5 py-3 font-medium text-primary-foreground hover:bg-primary/90"
          >
            Get started
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        {features.map((f) => (
          <article
            key={f.title}
            className="rounded-xl border border-border bg-card p-5"
          >
            <h2 className="font-semibold">{f.title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
