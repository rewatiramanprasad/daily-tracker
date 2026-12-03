"use client";

import { useEffect, useState } from "react";
import { ErrorMessage, cx } from "@/components/ui";
import { Skeleton } from "@/components/states";
import { unwrap } from "@/lib/api/client";
import { useApi } from "@/lib/api/use-api";
import {
  currentSubscription,
  pushSupport,
  subscribeDevice,
  type PushSupport,
} from "@/lib/push";
import { useProfile, useUpdateProfile } from "@/lib/queries";

/** Daily nudges: what to be reminded about, and turning notifications on for this device. */
export function RemindersForm() {
  const profile = useProfile();
  const update = useUpdateProfile();
  if (profile.isPending) return <Skeleton rows={2} />;
  if (profile.isError) return <ErrorMessage error={profile.error} />;
  const me = profile.data;

  return (
    <div className="flex flex-col gap-4">
      <Switch
        label="Water reminders"
        hint="10 am, 1 pm, 4 pm and 7 pm, if you're behind on water"
        checked={me.remind_water}
        onChange={(on) => update.mutate({ remind_water: on })}
      />
      <Switch
        label="Meal reminders"
        hint="1 pm and 9 pm, with the protein still to go"
        checked={me.remind_meals}
        onChange={(on) => update.mutate({ remind_meals: on })}
      />
      <ErrorMessage error={update.error} />
      <ThisDevice />
    </div>
  );
}

function Switch({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="flex min-h-14 items-center justify-between gap-4 rounded-2xl border border-border px-4 py-2 text-left hover:bg-muted"
    >
      <span className="flex flex-col">
        <span className="font-semibold">{label}</span>
        <span className="text-sm text-muted-foreground">{hint}</span>
      </span>
      <span
        aria-hidden
        className={cx(
          "relative h-7 w-12 shrink-0 rounded-full transition-colors",
          checked ? "bg-primary" : "bg-border-strong",
        )}
      >
        <span
          className={cx(
            "absolute top-1 size-5 rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-6" : "translate-x-1",
          )}
        />
      </span>
    </button>
  );
}

/** Notifications are per device: each phone or browser has to be turned on separately. */
function ThisDevice() {
  const api = useApi();
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    // Browser-only checks, so they run after mount (the server can't know).
    let active = true;
    const s = pushSupport();
    (s === "ok" ? currentSubscription() : Promise.resolve(null))
      .then((sub) => active && setEndpoint(sub?.endpoint ?? null))
      .catch(() => {})
      .finally(() => active && setSupport(s));
    return () => {
      active = false;
    };
  }, []);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await task();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const turnOn = () =>
    run(async () => {
      const { public_key } = unwrap(await api.GET("/v1/push/key"));
      if (!public_key)
        throw new Error("Reminders aren't set up on the server yet.");
      const body = await subscribeDevice(public_key);
      unwrap(await api.POST("/v1/push/subscriptions", { body }));
      setEndpoint(body.endpoint);
    });

  const turnOff = () =>
    run(async () => {
      const sub = await currentSubscription();
      await sub?.unsubscribe();
      if (endpoint)
        unwrap(
          await api.DELETE("/v1/push/subscriptions", { body: { endpoint } }),
        );
      setEndpoint(null);
    });

  const sendTest = () =>
    run(async () => {
      const { sent } = unwrap(await api.POST("/v1/push/test"));
      setMessage(
        sent ? "Test sent. Check your notifications." : "No device to send to.",
      );
    });

  if (support === null) return null;
  const box = "rounded-2xl bg-muted p-4 text-sm";
  if (support === "needs-install")
    return (
      <p className={box}>
        <strong>On iPhone:</strong> tap Share <span aria-hidden>⎋</span> →{" "}
        <strong>Add to Home Screen</strong>, open Daily Tracker from there, then
        come back here to turn on notifications.
      </p>
    );
  if (support === "unsupported")
    return (
      <p className={box}>
        This browser can&apos;t show notifications. Try Chrome or Safari on your
        phone.
      </p>
    );
  if (support === "denied")
    return (
      <p className={box}>
        Notifications are blocked for this site. Allow them in your
        browser&apos;s site settings, then reload.
      </p>
    );

  const button =
    "inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50";
  return (
    <div className="flex flex-col gap-3">
      {endpoint ? (
        <>
          <p className="flex items-center gap-2 text-sm font-medium text-success">
            <span aria-hidden>🔔</span> Notifications are on for this device.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={sendTest}
              className={cx(button, "bg-primary text-primary-foreground")}
            >
              Send a test
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={turnOff}
              className={cx(button, "border border-border hover:bg-muted")}
            >
              Turn off on this device
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={turnOn}
          className={cx(button, "w-fit bg-primary text-primary-foreground")}
        >
          <span aria-hidden className="mr-1.5">
            🔔
          </span>{" "}
          Turn on notifications
        </button>
      )}
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      <ErrorMessage error={error} />
    </div>
  );
}
