"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/** Adds `light` or `dark` to <html>; "system" follows the phone or computer setting. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
