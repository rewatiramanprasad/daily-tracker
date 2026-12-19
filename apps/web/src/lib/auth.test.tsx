import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/test/server";
import { SUPABASE, fakeSession, supabaseHandlers } from "@/test/supabase";
import { AuthProvider, useAuth } from "./auth";
import { createSupabaseClient } from "./supabase";

function Probe() {
  const auth = useAuth();
  if (auth.loading) return <p>loading</p>;
  return (
    <div>
      <p>user: {auth.user?.email ?? "none"}</p>
      <button onClick={() => auth.signIn("raman@test.dev", "pw").catch((e) => alert(e.message))}>
        sign in
      </button>
      <button onClick={() => auth.signUp("new@test.dev", "pw").then((r) => alert(r))}>sign up</button>
      <button onClick={() => auth.signOut()}>sign out</button>
      <button onClick={() => auth.getAccessToken().then((t) => alert(t ?? "no token"))}>token</button>
    </div>
  );
}

function setup() {
  const alerts: string[] = [];
  window.alert = (m?: unknown) => void alerts.push(String(m));
  render(
    <AuthProvider client={createSupabaseClient()}>
      <Probe />
    </AuthProvider>,
  );
  return { user: userEvent.setup(), alerts };
}

afterEach(() => localStorage.clear());

describe("AuthProvider", () => {
  it("starts logged out", async () => {
    setup();
    expect(await screen.findByText("user: none")).toBeInTheDocument();
  });

  it("signs in with email and password", async () => {
    server.use(supabaseHandlers.signInOk());
    const { user } = setup();
    await user.click(await screen.findByText("sign in"));
    expect(await screen.findByText("user: raman@test.dev")).toBeInTheDocument();
  });

  it("exposes the access token for API calls once signed in", async () => {
    server.use(supabaseHandlers.signInOk());
    const { user, alerts } = setup();
    await user.click(await screen.findByText("token"));
    await waitFor(() => expect(alerts).toEqual(["no token"]));
    await user.click(screen.getByText("sign in"));
    await screen.findByText("user: raman@test.dev");
    await user.click(screen.getByText("token"));
    await waitFor(() => expect(alerts[1]).toMatch(/^ey/));
  });

  it("rejects a wrong password with Supabase's message", async () => {
    server.use(supabaseHandlers.signInBadPassword());
    const { user, alerts } = setup();
    await user.click(await screen.findByText("sign in"));
    await waitFor(() => expect(alerts).toEqual(["Invalid login credentials"]));
    expect(screen.getByText("user: none")).toBeInTheDocument();
  });

  it("reports when sign-up needs email confirmation", async () => {
    server.use(supabaseHandlers.signUpNeedsConfirmation());
    const { user, alerts } = setup();
    await user.click(await screen.findByText("sign up"));
    await waitFor(() => expect(alerts).toEqual(["confirm-email"]));
  });

  it("sends the confirmation link back to this site, not the Supabase default", async () => {
    let redirect: string | null = null;
    server.use(
      http.post(`${SUPABASE}/auth/v1/signup`, ({ request }) => {
        redirect = new URL(request.url).searchParams.get("redirect_to");
        return HttpResponse.json({ ...fakeSession("new@test.dev").user });
      }),
    );
    const { user, alerts } = setup();
    await user.click(await screen.findByText("sign up"));
    await waitFor(() => expect(alerts).toEqual(["confirm-email"]));
    expect(redirect).toBe(`${window.location.origin}/today`);
  });

  it("can send the confirmation link to another page on this site, like an invite", async () => {
    let redirect: string | null = null;
    server.use(
      http.post(`${SUPABASE}/auth/v1/signup`, ({ request }) => {
        redirect = new URL(request.url).searchParams.get("redirect_to");
        return HttpResponse.json({ ...fakeSession("new@test.dev").user });
      }),
    );
    const alerts: string[] = [];
    window.alert = (m?: unknown) => void alerts.push(String(m));
    function Join() {
      const auth = useAuth();
      return <button onClick={() => auth.signUp("new@test.dev", "pw", "/join/t1").then((r) => alert(r))}>join</button>;
    }
    render(
      <AuthProvider client={createSupabaseClient()}>
        <Join />
      </AuthProvider>,
    );
    await userEvent.setup().click(await screen.findByText("join"));
    await waitFor(() => expect(alerts).toEqual(["confirm-email"]));
    expect(redirect).toBe(`${window.location.origin}/join/t1`);
  });

  it("signs out", async () => {
    server.use(supabaseHandlers.signInOk(), supabaseHandlers.signOutOk());
    const { user } = setup();
    await user.click(await screen.findByText("sign in"));
    await screen.findByText("user: raman@test.dev");
    await user.click(screen.getByText("sign out"));
    expect(await screen.findByText("user: none")).toBeInTheDocument();
  });
});
