"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

type Toast = {
  id: number;
  message: string;
  emoji?: string;
  action?: { label: string; onClick: () => void };
};

type Pending = { restore: () => void; commit: () => void; timer: ReturnType<typeof setTimeout> };

type ToastApi = {
  /** A short message above the tab bar (no action), e.g. a celebration. */
  notify: (message: string, emoji?: string) => void;
  /** Hide now; really delete after a few seconds unless the user taps Undo. */
  undo: (opts: { message: string; hide: () => void; restore: () => void; commit: () => void }) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({
  children,
  undoMs = 5000,
  notifyMs = 3500,
}: {
  children: React.ReactNode;
  undoMs?: number;
  notifyMs?: number;
}) {
  const [toast, setToast] = useState<Toast | null>(null);
  const pending = useRef<Pending | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(1);

  /** Runs the waiting delete now (a new toast replaces it, or the page is closing). */
  const flush = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    clearTimeout(p.timer);
    p.commit();
  }, []);

  const showFor = useCallback((t: Omit<Toast, "id">, ms: number) => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    const id = nextId.current++;
    setToast({ ...t, id });
    hideTimer.current = setTimeout(() => setToast((cur) => (cur?.id === id ? null : cur)), ms);
  }, []);

  const undo = useCallback<ToastApi["undo"]>(
    ({ message, hide, restore, commit }) => {
      flush();
      hide();
      const timer = setTimeout(flush, undoMs);
      pending.current = { restore, commit, timer };
      showFor(
        {
          message,
          action: {
            label: "Undo",
            onClick: () => {
              const p = pending.current;
              if (!p) return;
              pending.current = null;
              clearTimeout(p.timer);
              p.restore();
              setToast(null);
            },
          },
        },
        undoMs,
      );
    },
    [flush, showFor, undoMs],
  );

  const notify = useCallback<ToastApi["notify"]>(
    (message, emoji) => showFor({ message, emoji }, notifyMs),
    [showFor, notifyMs],
  );

  // Don't lose a delete when the tab closes or the app unmounts.
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  return (
    <ToastContext value={{ undo, notify }}>
      {children}
      {/* Always mounted so screen readers announce new messages. Sits above the phone tab bar. */}
      <div
        aria-live="polite"
        aria-atomic="true"
        data-toasts
        className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-[60] flex justify-center px-4 md:bottom-6"
      >
        {toast && (
          <div
            key={toast.id}
            className="pointer-events-auto flex min-h-12 w-full max-w-sm animate-rise items-center gap-3 rounded-2xl bg-foreground py-2 pr-2 pl-4 text-sm font-medium text-background shadow-xl motion-reduce:animate-none"
          >
            {toast.emoji && (
              <span aria-hidden className="text-lg">
                {toast.emoji}
              </span>
            )}
            <span className="flex-1">{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                onClick={toast.action.onClick}
                className="min-h-10 rounded-xl px-3 font-bold text-primary-soft hover:bg-background/10"
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext>
  );
}

function useToastApi(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("Wrap the app in <ToastProvider>");
  return api;
}

export const useUndo = () => useToastApi().undo;
export const useNotify = () => useToastApi().notify;
