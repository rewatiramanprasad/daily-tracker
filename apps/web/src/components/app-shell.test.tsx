import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeAuth, renderWithProviders } from "@/test/render";
import { navigation, router } from "@/test/router";
import { AppShell } from "./app-shell";

describe("AppShell", () => {
  it("redirects logged-out visitors to login", async () => {
    renderWithProviders(<AppShell>page</AppShell>, fakeAuth({ email: null }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByRole("button", { name: /log out/i })).not.toBeInTheDocument();
  });

  it("does not redirect while the session is still loading", () => {
    renderWithProviders(<AppShell>page</AppShell>, fakeAuth({ loading: true }));
    expect(router.replace).not.toHaveBeenCalled();
  });

  // Next.js prerenders pages before login is known, and must see the page
  // segment to validate instant navigation. Pages protect their data by
  // only calling the API once signed in (see queries.test.tsx).
  it("always renders the page segment, even while the session loads", () => {
    renderWithProviders(<AppShell>page content</AppShell>, fakeAuth({ loading: true }));
    expect(screen.getByText("page content")).toBeInTheDocument();
    expect(screen.getByRole("navigation")).toBeInTheDocument();
  });

  it("shows the page and navigation to a logged-in user", () => {
    renderWithProviders(<AppShell>secret page</AppShell>);
    expect(screen.getByText("secret page")).toBeInTheDocument();
    const nav = screen.getByRole("navigation");
    for (const [name, href] of [
      ["Today", "/today"],
      ["Protein", "/protein"],
      ["Expenses", "/expenses"],
      ["Reports", "/reports"],
      ["Settings", "/settings"],
    ]) {
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", href);
    }
    expect(nav).toBeInTheDocument();
  });

  it("marks the current page in the navigation", () => {
    navigation.pathname = "/expenses";
    renderWithProviders(<AppShell>x</AppShell>);
    expect(screen.getByRole("link", { name: "Expenses" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Today" })).not.toHaveAttribute("aria-current");
  });

  it("logs out and goes to the login page", async () => {
    const { user, auth } = renderWithProviders(<AppShell>x</AppShell>);
    await user.click(screen.getByRole("button", { name: /log out/i }));
    expect(auth.signOut).toHaveBeenCalled();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
  });
});
