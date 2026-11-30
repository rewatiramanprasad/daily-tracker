import type { Metadata } from "next";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card } from "@/components/ui";
import { BudgetForm } from "./budget-form";
import { PaymentForm } from "./payment-form";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings · Daily Tracker" };

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Card>
        <h2 className="mb-4 font-semibold">Profile</h2>
        <SettingsForm />
      </Card>
      <Card>
        <section aria-labelledby="budgets-title">
          <h2 id="budgets-title" className="mb-4 font-semibold">
            Monthly budgets
          </h2>
          <BudgetForm />
        </section>
      </Card>
      <Card>
        <section aria-labelledby="payments-title">
          <h2 id="payments-title" className="mb-4 font-semibold">
            Get paid back
          </h2>
          <PaymentForm />
        </section>
      </Card>
      <Card>
        <h2 className="mb-4 font-semibold">Appearance</h2>
        <ThemeToggle />
      </Card>
    </div>
  );
}
