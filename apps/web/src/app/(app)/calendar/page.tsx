import type { Metadata } from "next";
import { CalendarView } from "./calendar-view";

export const metadata: Metadata = { title: "Calendar · Daily Tracker" };

export default function CalendarPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold">Calendar</h1>
      <CalendarView />
    </div>
  );
}
