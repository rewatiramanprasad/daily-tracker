import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeAuth, renderWithProviders } from "@/test/render";
import { navigation, router } from "@/test/router";
import { AppShell } from "./app-shell";

describe("AppShell", () => {
  it("redirects logged-out visitors to login and hides the page", async () => {
    renderWithProviders(<AppShell>secret page</AppShell>, fakeAuth({ email: null }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText("secret page")).not.toBeInTheDocument();
  });

  it("waits while the session is loading", () => {
    renderWithProviders(<AppShell>secret page</AppShell>, fakeAuth({ loading: true }));
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    expect(screen.queryByText("secret page")).not.toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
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
