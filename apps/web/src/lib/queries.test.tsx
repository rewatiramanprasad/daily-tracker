import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { profile } from "@/test/fixtures";
import { fakeAuth, renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { useProfile } from "./queries";

function Name() {
  const me = useProfile();
  return <p>{me.isPending ? "pending" : me.data?.email}</p>;
}

function countRequests() {
  const counter = { n: 0 };
  server.use(
    http.get(`${API}/v1/me`, () => {
      counter.n++;
      return HttpResponse.json(profile());
    }),
  );
  return counter;
}

describe("queries", () => {
  it("call the API once signed in", async () => {
    const calls = countRequests();
    renderWithProviders(<Name />);
    expect(await screen.findByText("raman@test.dev")).toBeInTheDocument();
    expect(calls.n).toBe(1);
  });

  it.each([
    ["logged out", fakeAuth({ email: null })],
    ["session loading", fakeAuth({ loading: true })],
  ])("never call the API when %s", async (_label, auth) => {
    const calls = countRequests();
    renderWithProviders(<Name />, auth);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByText("pending")).toBeInTheDocument();
    expect(calls.n).toBe(0);
  });
});
