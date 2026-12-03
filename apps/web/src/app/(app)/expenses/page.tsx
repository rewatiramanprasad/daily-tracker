import type { Metadata } from "next";
import { ExpensesHero } from "@/components/page-heroes";
import { ExpenseTracker } from "./expense-tracker";

export const metadata: Metadata = { title: "Expenses · Daily Tracker" };

export default function ExpensesPage() {
  return (
    <div className="flex flex-col gap-6">
      <ExpensesHero />
      <ExpenseTracker />
    </div>
  );
}
