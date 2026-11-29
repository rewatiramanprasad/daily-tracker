import Link from "next/link";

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
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Daily Tracker</h1>
        <p className="max-w-xl text-lg text-zinc-600 dark:text-zinc-400">
          One place to plan what you eat and track what you spend, every single day.
        </p>
        <div>
          <Link
            href="/login"
            className="inline-block rounded-lg bg-emerald-600 px-5 py-3 font-medium text-white hover:bg-emerald-700"
          >
            Get started
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        {features.map((f) => (
          <article
            key={f.title}
            className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800"
          >
            <h2 className="font-semibold">{f.title}</h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{f.body}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
