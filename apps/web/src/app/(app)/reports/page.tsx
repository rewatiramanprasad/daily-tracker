import type { Metadata } from "next";
import { SpendingReport } from "./spending-report";

export const metadata: Metadata = { title: "Reports · Daily Tracker" };

export default function ReportsPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-extrabold">Reports</h1>
      <SpendingReport />
    </div>
  );
}
