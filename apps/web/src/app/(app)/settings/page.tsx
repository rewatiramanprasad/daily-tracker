import type { Metadata } from "next";
import { SettingsHero } from "@/components/page-heroes";
import { ThemeToggle } from "@/components/theme-toggle";
import { ChartIcon } from "@/components/icons";
import { Card, CardHeader } from "@/components/ui";
import { BudgetForm } from "./budget-form";
import { PaymentForm } from "./payment-form";
import { SettingsForm } from "./settings-form";
import { RemindersForm } from "./reminders-form";

export const metadata: Metadata = { title: "Settings · Daily Tracker" };

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <SettingsHero />
      <Card>
        <CardHeader title="Profile" icon="👤" className="mb-4" />
        <SettingsForm />
      </Card>
      <Card>
        <section aria-labelledby="budgets-title">
          <CardHeader id="budgets-title" title="Monthly budgets" icon={<ChartIcon />} tone="money" className="mb-4" />
          <BudgetForm />
        </section>
      </Card>
      <Card>
        <section aria-labelledby="payments-title">
          <CardHeader id="payments-title" title="Get paid back" icon="₹" tone="money" className="mb-4" />
          <PaymentForm />
        </section>
      </Card>
      <Card>
        <section aria-labelledby="reminders-title">
          <CardHeader id="reminders-title" title="Reminders" icon="🔔" tone="water" className="mb-4" />
          <RemindersForm />
        </section>
      </Card>
      <Card>
        <CardHeader title="Appearance" icon="🎨" tone="water" className="mb-4" />
        <ThemeToggle />
      </Card>
    </div>
  );
}
