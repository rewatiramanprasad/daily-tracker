import type { Metadata } from "next";
import { ReportsHero } from "@/components/page-heroes";
import { SpendingReport } from "./spending-report";

export const metadata: Metadata = { title: "Reports · Daily Tracker" };

export default function ReportsPage() {
  return (
    <div className="flex flex-col gap-6">
      <ReportsHero />
      <SpendingReport />
    </div>
  );
}
