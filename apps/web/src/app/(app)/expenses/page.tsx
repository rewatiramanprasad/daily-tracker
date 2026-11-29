import type { Metadata } from "next";
import { ExpenseTracker } from "./expense-tracker";

export const metadata: Metadata = { title: "Expenses · Daily Tracker" };

export default function ExpensesPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Expenses</h1>
      <ExpenseTracker />
    </div>
  );
}
