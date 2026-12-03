import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { HabitsPage } from "./habits-page";

const TODAY = "2026-11-30";

function habit(overrides: Partial<Schemas["HabitDay"]> = {}): Schemas["HabitDay"] {
  return {
    id: "h-water",
    name: "Water",
    emoji: "💧",
    target: 8,
    unit: "glasses",
    date: TODAY,
    count: 5,
    done: false,
    streak: 3,
    best_streak: 7,
    ...overrides,
  };
}

const GYM = habit({ id: "h-gym", name: "Gym", emoji: "🏋️", target: 1, unit: null, count: 0, streak: 0, best_streak: 2 });

function mockApi(habits: Schemas["HabitDay"][] = [habit(), GYM]) {
  const calls = { counts: [] as string[], created: [] as unknown[], deleted: [] as string[], dates: [] as string[] };
  server.use(
    http.get(`${API}/v1/habits`, ({ request }) => {
      calls.dates.push(new URL(request.url).searchParams.get("date")!);
      return HttpResponse.json(habits);
    }),
    http.put(`${API}/v1/habits/:id/days/:day`, async ({ params, request }) => {
      const { count } = (await request.json()) as { count: number };
      calls.counts.push(`${params.id} ${params.day} ${count}`);
      const h = habits.find((x) => x.id === params.id)!;
      return HttpResponse.json({ ...h, count, done: count >= h.target });
    }),
    http.post(`${API}/v1/habits`, async ({ request }) => {
      const body = await request.json();
      calls.created.push(body);
      return HttpResponse.json({ id: "new", unit: null, emoji: null, target: 1, ...(body as object) }, { status: 201 });
    }),
    http.delete(`${API}/v1/habits/:id`, ({ params }) => {
      calls.deleted.push(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return calls;
}

describe("Habits page", () => {
  it("shows each habit's progress and streak for today", async () => {
    const calls = mockApi();
    renderWithProviders(<HabitsPage today={TODAY} />);
    const water = await screen.findByRole("group", { name: /water/i });
    expect(within(water).getByText("5 / 8 glasses")).toBeInTheDocument();
    expect(within(water).getByText(/3-day streak/i)).toBeInTheDocument();
    expect(within(water).getByText(/best 7/i)).toBeInTheDocument();
    expect(calls.dates).toContain(TODAY);
  });

  it("adds a glass with +, and quick taps each count", async () => {
    const calls = mockApi();
    const { user } = renderWithProviders(<HabitsPage today={TODAY} />);
    const plus = await screen.findByRole("button", { name: /add one water/i });
    await user.click(plus);
    await user.click(plus);
    await waitFor(() =>
      expect(calls.counts).toEqual([`h-water ${TODAY} 6`, `h-water ${TODAY} 7`]),
    );
  });

  it("takes one away with −, but not below zero", async () => {
    const calls = mockApi([habit({ count: 1 })]);
    const { user } = renderWithProviders(<HabitsPage today={TODAY} />);
    const minus = await screen.findByRole("button", { name: /remove one water/i });
    await user.click(minus);
    await waitFor(() => expect(calls.counts).toEqual([`h-water ${TODAY} 0`]));
    await waitFor(() => expect(minus).toBeDisabled());
  });

  it("ticks a once-a-day habit done, and can untick it", async () => {
    const calls = mockApi([GYM, habit({ id: "h-read", name: "Read", emoji: null, target: 1, unit: null, count: 1, done: true })]);
    const { user } = renderWithProviders(<HabitsPage today={TODAY} />);
    const gym = await screen.findByRole("button", { name: /mark gym done/i });
    expect(gym).toHaveAttribute("aria-pressed", "false");
    await user.click(gym);
    const read = screen.getByRole("button", { name: /mark read done/i });
    expect(read).toHaveAttribute("aria-pressed", "true");
    await user.click(read);
    await waitFor(() =>
      expect(calls.counts).toEqual([`h-gym ${TODAY} 1`, `h-read ${TODAY} 0`]),
    );
  });

  it("starts water tracking in one tap", async () => {
    const calls = mockApi([]);
    const { user } = renderWithProviders(<HabitsPage today={TODAY} />);
    await user.click(await screen.findByRole("button", { name: /water · 8 glasses/i }));
    await waitFor(() =>
      expect(calls.created).toEqual([{ name: "Water", emoji: "💧", target: 8, unit: "glasses" }]),
    );
  });

  it("only suggests starters you don't have yet", async () => {
    mockApi([habit()]);
    renderWithProviders(<HabitsPage today={TODAY} />);
    await screen.findByRole("group", { name: /water/i });
    expect(screen.queryByRole("button", { name: /water · 8 glasses/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /walk/i })).toBeInTheDocument();
  });

  it("adds your own habit", async () => {
    const calls = mockApi([]);
    const { user } = renderWithProviders(<HabitsPage today={TODAY} />);
    await user.type(await screen.findByLabelText(/^habit$/i), "Skincare");
    await user.clear(screen.getByLabelText(/times a day/i));
    await user.type(screen.getByLabelText(/times a day/i), "2");
    await user.click(screen.getByRole("button", { name: /add habit/i }));
    await waitFor(() =>
      expect(calls.created).toEqual([{ name: "Skincare", emoji: null, target: 2, unit: null }]),
    );
  });

  it("deletes a habit", async () => {
    const calls = mockApi();
    const { user } = renderWithProviders(<HabitsPage today={TODAY} />);
    await user.click(await screen.findByRole("button", { name: /delete gym/i }));
    await waitFor(() => expect(calls.deleted).toEqual(["h-gym"]));
  });

  it("celebrates reaching a goal, and a streak milestone", async () => {
    mockApi([habit({ count: 7, streak: 6 }), GYM]);
    const { user } = renderWithProviders(<HabitsPage today={TODAY} />);
    await user.click(await screen.findByRole("button", { name: /add one water/i }));
    expect(await screen.findByText(/water goal reached/i)).toBeInTheDocument();
    expect(screen.getByText(/7-day streak!/i)).toBeInTheDocument();
  });

  it("does not celebrate a step that doesn't reach the goal", async () => {
    mockApi([habit({ count: 5 }), GYM]);
    const { user } = renderWithProviders(<HabitsPage today={TODAY} />);
    await user.click(await screen.findByRole("button", { name: /add one water/i }));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/goal reached/i)).not.toBeInTheDocument();
  });

  it("celebrates ticking off a once-a-day habit", async () => {
    mockApi();
    const { user } = renderWithProviders(<HabitsPage today={TODAY} />);
    await user.click(await screen.findByRole("button", { name: /mark gym done/i }));
    expect(await screen.findByText(/gym done/i)).toBeInTheDocument();
  });
});
