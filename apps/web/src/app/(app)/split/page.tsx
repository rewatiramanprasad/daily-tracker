import type { Metadata } from "next";
import { SplitShare } from "./split-share";

export const metadata: Metadata = { title: "Split & share · Daily Tracker" };

export default function SplitPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-extrabold">Split &amp; share</h1>
      <SplitShare />
    </div>
  );
}
