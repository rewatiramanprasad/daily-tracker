import Link from "next/link";
import { CalendarIcon, HabitIcon, ProteinIcon, SplitIcon, WalletIcon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { ProgressRing } from "@/components/progress-ring";

const TONE = {
  primary: "bg-primary-soft text-primary-soft-foreground",
  water: "bg-water-soft text-water-soft-foreground",
  money: "bg-money-soft text-money-soft-foreground",
  habit: "bg-habit-soft text-habit-soft-foreground",
} as const;

const features = [
  {
    title: "Protein planner",
    body: "A daily target from your weight, with Indian food combos for veg, vegan, egg or non-veg, using what's in your fridge first.",
    icon: <ProteinIcon />,
    tone: "primary",
  },
  {
    title: "Expense tracker",
    body: "From chai to rent, see where every rupee goes by category, month and year, with budgets that warn you early.",
    icon: <WalletIcon />,
    tone: "money",
  },
  {
    title: "Split with friends",
    body: "Paid for a friend? Split it, send a WhatsApp statement with a UPI pay link, and mark it paid.",
    icon: <SplitIcon />,
    tone: "money",
  },
  {
    title: "Water & habits",
    body: "Tap to log glasses of water, tick off walks and reading, and keep your streaks going.",
    icon: <HabitIcon />,
    tone: "water",
  },
  {
    title: "Calendar",
    body: "Any day or month at a glance: protein goals met and money spent.",
    icon: <CalendarIcon />,
    tone: "primary",
  },
  {
    title: "Today's colour",
    body: "A fun outfit colour for the day, from the weekday and your zodiac sign.",
    icon: <span className="text-base">👕</span>,
    tone: "habit",
  },
] as const;

export default function Home() {
  return (
    <main className="relative flex-1 overflow-hidden">
      {/* Background glow; decorative only. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-40 -z-10 flex justify-center">
        <div className="h-[28rem] w-[56rem] rounded-full bg-linear-to-r from-primary/25 via-water/20 to-money/20 blur-3xl" />
      </div>

      <div className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-6 pt-12 pb-20 sm:pt-20">
        <section className="grid items-center gap-12 md:grid-cols-[1.1fr_0.9fr]">
          <div className="flex flex-col gap-6">
            <Logo size={56} />
            <h1 className="text-5xl font-extrabold sm:text-6xl">
              <span className="bg-linear-to-r from-primary to-water bg-clip-text text-transparent">
                Daily Tracker
              </span>
            </h1>
            <p className="max-w-lg text-lg text-muted-foreground sm:text-xl">
              Protein, money, water and habits in one simple app. Plan what you eat and track what you
              spend, every single day.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/login"
                className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-primary px-6 font-display font-bold text-primary-foreground shadow-lg shadow-primary/25 transition hover:bg-primary/90 active:scale-[0.98]"
              >
                Get started <span aria-hidden>→</span>
              </Link>
              <span className="text-sm text-muted-foreground">Free · works on your phone</span>
            </div>
          </div>

          <PhonePreview />
        </section>

        <section aria-labelledby="features-title" className="flex flex-col gap-6">
          <h2 id="features-title" className="text-2xl font-extrabold sm:text-3xl">
            Everything for your day
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <li
                key={f.title}
                className="rounded-2xl border border-border bg-card p-5 shadow-sm shadow-black/[0.03] transition hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none"
              >
                <span
                  aria-hidden
                  className={`mb-3 flex size-10 items-center justify-center rounded-xl [&_svg]:size-5 ${TONE[f.tone]}`}
                >
                  {f.icon}
                </span>
                <h3 className="font-display font-bold">{f.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{f.body}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

/** A small, static picture of the Today screen. Decorative: hidden from screen readers. */
function PhonePreview() {
  return (
    <div aria-hidden className="mx-auto w-full max-w-[18rem] select-none md:rotate-2">
      <div className="rounded-[2.5rem] border-[10px] border-zinc-900 bg-background p-3 shadow-2xl shadow-black/20 dark:border-zinc-700">
        <div className="rounded-3xl bg-linear-to-br from-hero-from to-hero-to p-4 text-hero-foreground">
          <p className="text-[10px] opacity-90">Thursday, 3 December</p>
          <p className="font-display text-lg font-extrabold">Hi, Raman 👋</p>
          <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
            {[
              { v: 41, m: 70, t: "41 / 70 g", e: "🥗" },
              { v: 5, m: 8, t: "5 / 8", e: "💧" },
              { v: 2, m: 3, t: "2 / 3", e: "🔥" },
            ].map((s) => (
              <div key={s.e} className="flex flex-col items-center gap-1 rounded-xl bg-white/10 py-2">
                <ProgressRing value={s.v} max={s.m} size={40}>
                  <span className="text-xs">{s.e}</span>
                </ProgressRing>
                <span className="font-display text-[10px] font-bold">{s.t}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-xl bg-white px-3 py-2 text-emerald-900">
            <p className="font-display text-xs font-bold">Log food</p>
            <p className="text-[10px] text-emerald-800">29 g protein to go today</p>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-2">
          <div className="rounded-2xl border border-border bg-card p-3">
            <p className="font-display text-xs font-bold">💧 Water</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full w-[62%] rounded-full bg-water" />
            </div>
          </div>
          <div className="flex gap-2">
            <div className="flex-1 rounded-2xl border border-border bg-card p-3">
              <p className="text-[10px] text-muted-foreground">Spent today</p>
              <p className="font-display text-sm font-extrabold">₹440</p>
            </div>
            <div className="flex-1 rounded-2xl border border-border bg-card p-3">
              <p className="text-[10px] text-muted-foreground">Streak</p>
              <p className="font-display text-sm font-extrabold text-habit">🔥 12 days</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
