import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fakeAuth, renderWithProviders } from "@/test/render";
import { router } from "@/test/router";
import { API, server } from "@/test/server";
import { JoinInvite } from "./join-invite";

const PREVIEW = { inviter_name: "Raman", friend_name: "Adarsh", you_owe: "600.00" };

function mockApi({ preview = PREVIEW as object | null, friends = [] as object[] } = {}) {
  const accepted: unknown[] = [];
  server.use(
    http.get(`${API}/v1/invites/:token`, () =>
      preview
        ? HttpResponse.json(preview)
        : HttpResponse.json({ detail: "This invite has expired or was used" }, { status: 404 }),
    ),
    http.get(`${API}/v1/friends`, () => HttpResponse.json(friends)),
    http.post(`${API}/v1/invites/:token/accept`, async ({ request }) => {
      accepted.push(await request.json());
      return HttpResponse.json({ id: "f-raman", name: "Raman", owes: "0.00", i_owe: "600.00", linked: true });
    }),
  );
  return accepted;
}

describe("JoinInvite", () => {
  it("sends logged-out visitors to log in, then back here", async () => {
    mockApi();
    renderWithProviders(<JoinInvite token="tok123" />, fakeAuth({ email: null }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login?next=%2Fjoin%2Ftok123"));
  });

  it("shows who invited you and what you owe, then connects", async () => {
    const accepted = mockApi();
    const { user } = renderWithProviders(<JoinInvite token="tok123" />);
    expect(await screen.findByRole("heading", { name: /raman wants to split with you/i })).toBeInTheDocument();
    expect(screen.getByText("₹600.00")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /accept and connect/i }));
    await waitFor(() => expect(accepted).toEqual([{}]));
    expect(await screen.findByText(/you're connected with raman/i)).toBeInTheDocument();
    expect(router.push).toHaveBeenCalledWith("/split");
  });

  it("lets you use a friend you already track instead of adding a new one", async () => {
    const accepted = mockApi({
      friends: [{ id: "f-bhai", name: "Raman bhai", owes: "150.00", i_owe: "0.00", linked: false }],
    });
    const { user } = renderWithProviders(<JoinInvite token="tok123" />);
    await user.selectOptions(await screen.findByRole("combobox", { name: /save raman as/i }), "f-bhai");
    await user.click(screen.getByRole("button", { name: /accept and connect/i }));
    await waitFor(() => expect(accepted).toEqual([{ friend_id: "f-bhai" }]));
  });

  it("explains an expired or used invite", async () => {
    mockApi({ preview: null });
    renderWithProviders(<JoinInvite token="old" />);
    expect(await screen.findByRole("heading", { name: /this invite has expired/i })).toBeInTheDocument();
    expect(screen.getByText(/ask your friend to send a new one/i)).toBeInTheDocument();
  });
});
