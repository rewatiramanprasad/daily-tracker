import type { Metadata } from "next";
import { CalendarHero } from "@/components/page-heroes";
import { CalendarView } from "./calendar-view";

export const metadata: Metadata = { title: "Calendar · Daily Tracker" };

export default function CalendarPage() {
  return (
    <div className="flex flex-col gap-6">
      <CalendarHero />
      <CalendarView />
    </div>
  );
}
