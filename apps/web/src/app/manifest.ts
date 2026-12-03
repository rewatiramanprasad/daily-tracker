import type { MetadataRoute } from "next";

/** Lets phones install the app ("Add to Home screen") with its own icon and no browser bar. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Daily Tracker",
    short_name: "Daily Tracker",
    description: "Protein, money, water and habits, every day.",
    start_url: "/today",
    display: "standalone",
    background_color: "#f7f8f7",
    theme_color: "#047857",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // Full-bleed green with the mark inside the 80% safe zone, for Android's round/squircle masks.
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
