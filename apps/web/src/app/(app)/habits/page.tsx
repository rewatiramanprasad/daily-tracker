import type { Metadata } from "next";
import { HabitsHero } from "@/components/page-heroes";
import { HabitsPage } from "./habits-page";

export const metadata: Metadata = { title: "Habits · Daily Tracker" };

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <HabitsHero />
      <HabitsPage />
    </div>
  );
}
