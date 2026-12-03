import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { profile } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { RemindersForm } from "./reminders-form";

const SUBSCRIPTION = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc",
  keys: { p256dh: "BKey", auth: "auth" },
};

/** A browser that supports push, with the given permission and an existing subscription or not. */
function fakeBrowser(permission: NotificationPermission, subscribed = false) {
  const unsubscribe = vi.fn().mockResolvedValue(true);
  const sub = { ...SUBSCRIPTION, toJSON: () => SUBSCRIPTION, unsubscribe };
  const pushManager = {
    getSubscription: vi.fn().mockResolvedValue(subscribed ? sub : null),
    subscribe: vi.fn().mockResolvedValue(sub),
  };
  const registration = { pushManager };
  vi.stubGlobal("PushManager", function PushManager() {});
  vi.stubGlobal("Notification", {
    permission,
    requestPermission: vi.fn().mockResolvedValue("granted"),
  });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { register: vi.fn().mockResolvedValue(registration), ready: Promise.resolve(registration) },
  });
  return { pushManager, unsubscribe };
}

function mockApi(saved = profile()) {
  const calls = { patched: [] as unknown[], subscribed: [] as unknown[], unsubscribed: [] as unknown[], tests: 0 };
  server.use(
    http.get(`${API}/v1/me`, () => HttpResponse.json(saved)),
    http.patch(`${API}/v1/me`, async ({ request }) => {
      const body = (await request.json()) as object;
      calls.patched.push(body);
      return HttpResponse.json({ ...saved, ...body });
    }),
    http.get(`${API}/v1/push/key`, () => HttpResponse.json({ public_key: "BPublicKey" })),
    http.post(`${API}/v1/push/subscriptions`, async ({ request }) => {
      calls.subscribed.push(await request.json());
      return HttpResponse.json({ ok: true }, { status: 201 });
    }),
    http.delete(`${API}/v1/push/subscriptions`, async ({ request }) => {
      calls.unsubscribed.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${API}/v1/push/test`, () => {
      calls.tests += 1;
      return HttpResponse.json({ sent: 1 });
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  // @ts-expect-error - test cleanup of the stubbed property
  delete navigator.serviceWorker;
});

describe("RemindersForm", () => {
  it("switches water and meal reminders on and off", async () => {
    fakeBrowser("granted", true);
    const calls = mockApi();
    const { user } = renderWithProviders(<RemindersForm />);
    await user.click(await screen.findByRole("switch", { name: /water reminders/i }));
    await user.click(screen.getByRole("switch", { name: /meal reminders/i }));
    await waitFor(() =>
      expect(calls.patched).toEqual([{ remind_water: true }, { remind_meals: true }]),
    );
  });

  it("turns on notifications for this phone and saves the subscription", async () => {
    const { pushManager } = fakeBrowser("default");
    const calls = mockApi();
    const { user } = renderWithProviders(<RemindersForm />);
    await user.click(await screen.findByRole("button", { name: /turn on notifications/i }));
    await waitFor(() => expect(calls.subscribed).toEqual([SUBSCRIPTION]));
    expect(pushManager.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true }),
    );
    expect(await screen.findByText(/notifications are on for this device/i)).toBeInTheDocument();
  });

  it("sends a test notification and can turn this phone off", async () => {
    const { unsubscribe } = fakeBrowser("granted", true);
    const calls = mockApi();
    const { user } = renderWithProviders(<RemindersForm />);
    await user.click(await screen.findByRole("button", { name: /send a test/i }));
    await waitFor(() => expect(calls.tests).toBe(1));
    await user.click(screen.getByRole("button", { name: /turn off on this device/i }));
    await waitFor(() => expect(calls.unsubscribed).toEqual([{ endpoint: SUBSCRIPTION.endpoint }]));
    expect(unsubscribe).toHaveBeenCalled();
  });

  it("explains when notifications are blocked", async () => {
    fakeBrowser("denied");
    mockApi();
    renderWithProviders(<RemindersForm />);
    expect(await screen.findByText(/blocked/i)).toBeInTheDocument();
  });

  it("tells iPhone users to add the app to the Home Screen first", async () => {
    mockApi();
    vi.stubGlobal("navigator", { ...navigator, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" });
    renderWithProviders(<RemindersForm />);
    expect(await screen.findByText(/add to home screen/i)).toBeInTheDocument();
  });
});
