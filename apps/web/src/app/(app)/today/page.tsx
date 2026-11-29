import type { Metadata } from "next";
import { TodayDashboard } from "./today-dashboard";

export const metadata: Metadata = { title: "Today · Daily Tracker" };

export default function TodayPage() {
  return <TodayDashboard />;
}
