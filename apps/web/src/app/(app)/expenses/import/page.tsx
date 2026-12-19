import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { ImportPayments } from "./import-payments";

export const metadata: Metadata = { title: "Import payments · Daily Tracker" };

export default function ImportPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHero
        title="Import payments"
        eyebrow="Expenses"
        tone="money"
        subtitle="Add your GPay payments in one go. We remember each shop's category."
      />
      <ImportPayments />
    </div>
  );
}
