import type { Metadata } from "next";
import { HabitsPage } from "./habits-page";

export const metadata: Metadata = { title: "Habits · Daily Tracker" };

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Water &amp; habits</h1>
      <HabitsPage />
    </div>
  );
}
