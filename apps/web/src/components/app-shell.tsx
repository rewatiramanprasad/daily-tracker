"use client";

import Link from "next/link";
import { Logo } from "./logo";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import {
  CalendarIcon,
  ChartIcon,
  HabitIcon,
  HomeIcon,
  LogoutIcon,
  MoreIcon,
  PlusIcon,
  ProteinIcon,
  SettingsIcon,
  SplitIcon,
  WalletIcon,
} from "@/components/icons";
import { Button, cx } from "@/components/ui";
import { useAuth } from "@/lib/auth";

/** Desktop top navigation. */
const NAV = [
  { href: "/today", label: "Today" },
  { href: "/calendar", label: "Calendar" },
  { href: "/protein", label: "Protein" },
  { href: "/expenses", label: "Expenses" },
  { href: "/split", label: "Split" },
  { href: "/habits", label: "Habits" },
  { href: "/reports", label: "Reports" },
  { href: "/settings", label: "Settings" },
] as const;

/** Phone tab bar, in thumb reach. Logging lives behind the centre + button. */
const TABS = [
  { href: "/today", label: "Today", Icon: HomeIcon },
  { href: "/calendar", label: "Calendar", Icon: CalendarIcon },
  { href: "/reports", label: "Reports", Icon: ChartIcon },
] as const;

const QUICK_ADD = [
  { href: "/protein", label: "Log food", hint: "Add what you ate", Icon: ProteinIcon },
  { href: "/expenses", label: "Add expense", hint: "Record what you spent", Icon: WalletIcon },
] as const;

const MORE = [
  { href: "/protein", label: "Protein", Icon: ProteinIcon },
  { href: "/expenses", label: "Expenses", Icon: WalletIcon },
  { href: "/split", label: "Split & share", Icon: SplitIcon },
  { href: "/habits", label: "Water & habits", Icon: HabitIcon },
  { href: "/settings", label: "Settings", Icon: SettingsIcon },
] as const;

type Sheet = "add" | "more" | null;

/**
 * Always renders the page so Next.js can prerender and validate it. The page
 * itself stays empty until signed in, because every query waits for the session.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sheet, setSheet] = useState<Sheet>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  const close = useCallback(() => setSheet(null), []);
  const toggle = (next: Exclude<Sheet, null>) => setSheet((s) => (s === next ? null : next));

  async function logOut() {
    setSheet(null);
    await signOut();
    router.replace("/login");
  }

  const moreActive = MORE.some((m) => m.href === pathname);

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-4">
          <Link href="/today" className="flex min-h-11 items-center gap-2 font-display font-extrabold md:hidden">
            <Logo size={28} decorative />
            Daily Tracker
          </Link>
          <nav aria-label="Main" className="hidden gap-1 md:flex">
            {NAV.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap",
                    active ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          {/* Desktop only: on phones, Log out lives under More. */}
          {user && (
            <div className="hidden md:block">
              <Button variant="ghost" onClick={logOut}>
                Log out
              </Button>
            </div>
          )}
        </div>
      </header>

      {/* Bottom padding keeps content clear of the phone tab bar. */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+6rem)] md:pb-10">
        {children}
      </main>

      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <ul className="mx-auto grid h-16 max-w-md grid-cols-5 items-center">
          {TABS.slice(0, 2).map((t) => (
            <li key={t.href}>
              <TabLink {...t} active={pathname === t.href} onNavigate={close} />
            </li>
          ))}
          <li className="flex justify-center">
            <button
              ref={addButton}
              type="button"
              aria-label="Quick add"
              aria-expanded={sheet === "add"}
              aria-haspopup="dialog"
              onClick={() => toggle("add")}
              className={cx(
                "-mt-6 flex size-14 items-center justify-center rounded-full bg-linear-to-br from-hero-from to-hero-to text-hero-foreground shadow-lg shadow-hero-from/30 ring-4 ring-background transition active:scale-95",
                sheet === "add" && "rotate-45",
              )}
            >
              <PlusIcon className="size-7" />
            </button>
          </li>
          <li>
            <TabLink {...TABS[2]} active={pathname === TABS[2].href} onNavigate={close} />
          </li>
          <li>
            <button
              ref={moreButton}
              type="button"
              aria-label="More"
              aria-expanded={sheet === "more"}
              aria-haspopup="dialog"
              data-active={moreActive}
              onClick={() => toggle("more")}
              className={tabClass(moreActive || sheet === "more")}
            >
              <MoreIcon />
              <span aria-hidden className="text-xs">
                More
              </span>
            </button>
          </li>
        </ul>
      </nav>

      {sheet === "add" && (
        <BottomSheet title="Quick add" onClose={close} returnFocus={addButton}>
          <ul className="flex flex-col gap-2">
            {QUICK_ADD.map(({ href, label, hint, Icon }) => (
              <li key={label}>
                <Link
                  href={href}
                  onClick={close}
                  className="flex min-h-14 items-center gap-3 rounded-xl px-3 hover:bg-muted"
                >
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
                    <Icon />
                  </span>
                  <span className="flex flex-col">
                    <span className="font-medium">{label}</span>
                    <span className="text-sm text-muted-foreground">{hint}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </BottomSheet>
      )}

      {sheet === "more" && (
        <BottomSheet title="More" onClose={close} returnFocus={moreButton}>
          <ul className="flex flex-col gap-1">
            {MORE.map(({ href, label, Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  onClick={close}
                  aria-current={pathname === href ? "page" : undefined}
                  className="flex min-h-12 items-center gap-3 rounded-xl px-3 font-medium hover:bg-muted aria-[current=page]:text-primary"
                >
                  <Icon />
                  {label}
                </Link>
              </li>
            ))}
            {user && (
              <li>
                <button
                  type="button"
                  onClick={logOut}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 font-medium text-danger hover:bg-danger-soft"
                >
                  <LogoutIcon />
                  Log out
                </button>
              </li>
            )}
          </ul>
        </BottomSheet>
      )}
    </div>
  );
}

function tabClass(active: boolean) {
  return cx(
    "flex min-h-12 w-full flex-col items-center justify-center gap-0.5 font-medium",
    active ? "text-primary" : "text-muted-foreground",
  );
}

function TabLink({
  href,
  label,
  Icon,
  active,
  onNavigate,
}: {
  href: string;
  label: string;
  Icon: (p: { className?: string }) => React.ReactNode;
  active: boolean;
  onNavigate: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={tabClass(active)}
    >
      <Icon />
      <span className="text-xs">{label}</span>
    </Link>
  );
}
