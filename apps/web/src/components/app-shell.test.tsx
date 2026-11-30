import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fakeAuth, renderWithProviders } from "@/test/render";
import { navigation, router } from "@/test/router";
import { AppShell } from "./app-shell";

const topNav = () => screen.getByRole("navigation", { name: "Main" });
const tabBar = () => screen.getByRole("navigation", { name: "Tabs" });

describe("AppShell: auth", () => {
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
    expect(topNav()).toBeInTheDocument();
    expect(tabBar()).toBeInTheDocument();
  });
});

describe("AppShell: desktop top navigation", () => {
  it("links to every section", () => {
    renderWithProviders(<AppShell>x</AppShell>);
    for (const [name, href] of [
      ["Today", "/today"],
      ["Calendar", "/calendar"],
      ["Protein", "/protein"],
      ["Expenses", "/expenses"],
      ["Split", "/split"],
      ["Habits", "/habits"],
      ["Reports", "/reports"],
      ["Settings", "/settings"],
    ]) {
      expect(within(topNav()).getByRole("link", { name })).toHaveAttribute("href", href);
    }
  });

  it("marks the current page", () => {
    navigation.pathname = "/expenses";
    renderWithProviders(<AppShell>x</AppShell>);
    expect(within(topNav()).getByRole("link", { name: "Expenses" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(topNav()).getByRole("link", { name: "Today" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("logs out and goes to the login page", async () => {
    const { user, auth } = renderWithProviders(<AppShell>x</AppShell>);
    await user.click(within(screen.getByRole("banner")).getByRole("button", { name: /log out/i }));
    expect(auth.signOut).toHaveBeenCalled();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
  });
});

describe("AppShell: mobile tab bar", () => {
  it("has Today, Calendar and Reports tabs plus quick add and More", () => {
    renderWithProviders(<AppShell>x</AppShell>);
    const tabs = tabBar();
    expect(within(tabs).getByRole("link", { name: "Today" })).toHaveAttribute("href", "/today");
    expect(within(tabs).getByRole("link", { name: "Calendar" })).toHaveAttribute(
      "href",
      "/calendar",
    );
    expect(within(tabs).getByRole("link", { name: "Reports" })).toHaveAttribute("href", "/reports");
    expect(within(tabs).getByRole("button", { name: "Quick add" })).toBeInTheDocument();
    expect(within(tabs).getByRole("button", { name: "More" })).toBeInTheDocument();
  });

  it("marks the current tab", () => {
    navigation.pathname = "/calendar";
    renderWithProviders(<AppShell>x</AppShell>);
    expect(within(tabBar()).getByRole("link", { name: "Calendar" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("marks More as current on pages that live in the More menu", () => {
    navigation.pathname = "/expenses";
    renderWithProviders(<AppShell>x</AppShell>);
    expect(within(tabBar()).getByRole("button", { name: "More" })).toHaveAttribute(
      "data-active",
      "true",
    );
  });

  it("quick add opens a menu with Log food and Add expense", async () => {
    const { user } = renderWithProviders(<AppShell>x</AppShell>);
    const plus = within(tabBar()).getByRole("button", { name: "Quick add" });
    expect(plus).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: /log food/i })).not.toBeInTheDocument();

    await user.click(plus);
    expect(plus).toHaveAttribute("aria-expanded", "true");
    const sheet = screen.getByRole("dialog", { name: "Quick add" });
    expect(within(sheet).getByRole("link", { name: /log food/i })).toHaveAttribute(
      "href",
      "/protein",
    );
    expect(within(sheet).getByRole("link", { name: /add expense/i })).toHaveAttribute(
      "href",
      "/expenses",
    );
  });

  it("More opens Protein, Expenses, Split, Habits, Settings and Log out", async () => {
    const { user, auth } = renderWithProviders(<AppShell>x</AppShell>);
    await user.click(within(tabBar()).getByRole("button", { name: "More" }));
    const sheet = screen.getByRole("dialog", { name: "More" });
    for (const [name, href] of [
      [/protein/i, "/protein"],
      [/expenses/i, "/expenses"],
      [/split/i, "/split"],
      [/habits/i, "/habits"],
      [/settings/i, "/settings"],
    ] as const) {
      expect(within(sheet).getByRole("link", { name })).toHaveAttribute("href", href);
    }
    await user.click(within(sheet).getByRole("button", { name: /log out/i }));
    expect(auth.signOut).toHaveBeenCalled();
  });

  it("closes a sheet with Escape, the backdrop, or by choosing a link", async () => {
    const { user } = renderWithProviders(<AppShell>x</AppShell>);
    const plus = within(tabBar()).getByRole("button", { name: "Quick add" });

    await user.click(plus);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(plus).toHaveFocus(); // focus returns to the button that opened it

    await user.click(plus);
    await user.click(screen.getByRole("button", { name: /close/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(plus);
    await user.click(screen.getByRole("link", { name: /log food/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("moves focus into an opened sheet", async () => {
    const { user } = renderWithProviders(<AppShell>x</AppShell>);
    await user.click(within(tabBar()).getByRole("button", { name: "Quick add" }));
    expect(screen.getByRole("link", { name: /log food/i })).toHaveFocus();
  });

  it("only one sheet is open at a time", async () => {
    const { user } = renderWithProviders(<AppShell>x</AppShell>);
    await user.click(within(tabBar()).getByRole("button", { name: "Quick add" }));
    await user.click(within(tabBar()).getByRole("button", { name: "More" }));
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByRole("dialog", { name: "More" })).toBeInTheDocument();
  });
});
