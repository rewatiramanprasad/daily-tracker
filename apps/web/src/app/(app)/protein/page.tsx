import type { Metadata } from "next";
import { ProteinTracker } from "./protein-tracker";

export const metadata: Metadata = { title: "Protein · Daily Tracker" };

export default function ProteinPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-extrabold">Protein</h1>
      <ProteinTracker />
    </div>
  );
}
