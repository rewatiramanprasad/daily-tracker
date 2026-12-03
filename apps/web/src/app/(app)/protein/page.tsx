import type { Metadata } from "next";
import { ProteinHero } from "@/components/page-heroes";
import { ProteinTracker } from "./protein-tracker";

export const metadata: Metadata = { title: "Protein · Daily Tracker" };

export default function ProteinPage() {
  return (
    <div className="flex flex-col gap-6">
      <ProteinHero />
      <ProteinTracker />
    </div>
  );
}
