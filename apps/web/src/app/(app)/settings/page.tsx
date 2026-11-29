import type { Metadata } from "next";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card } from "@/components/ui";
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
        <h2 className="mb-4 font-semibold">Appearance</h2>
        <ThemeToggle />
      </Card>
    </div>
  );
}
