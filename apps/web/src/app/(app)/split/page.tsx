import type { Metadata } from "next";
import { SplitHero } from "@/components/page-heroes";
import { SplitShare } from "./split-share";

export const metadata: Metadata = { title: "Split & share · Daily Tracker" };

export default function SplitPage() {
  return (
    <div className="flex flex-col gap-6">
      <SplitHero />
      <SplitShare />
    </div>
  );
}
