import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { fakeAuth, renderWithProviders } from "@/test/render";
import { navigation, router } from "@/test/router";
import { LoginForm } from "./login-form";

const loggedOut = (o = {}) => fakeAuth({ email: null, ...o });

async function fill(user: ReturnType<typeof renderWithProviders>["user"]) {
  await user.type(screen.getByLabelText(/email/i), "raman@test.dev");
  await user.type(screen.getByLabelText("Password"), "secret123");
}

describe("LoginForm", () => {
  it("signs in and goes to today's page", async () => {
    const auth = loggedOut();
    const { user } = renderWithProviders(<LoginForm />, auth);
    await fill(user);
    await user.click(screen.getByRole("button", { name: /^log in$/i }));
    expect(auth.signIn).toHaveBeenCalledWith("raman@test.dev", "secret123");
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/today"));
  });

  it("shows the error when sign-in fails", async () => {
    const auth = loggedOut({
      signIn: vi.fn().mockRejectedValue(new Error("Invalid login credentials")),
    });
    const { user } = renderWithProviders(<LoginForm />, auth);
    await fill(user);
    await user.click(screen.getByRole("button", { name: /^log in$/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid login credentials");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("can switch to creating an account", async () => {
    const auth = loggedOut();
    const { user } = renderWithProviders(<LoginForm />, auth);
    await user.click(screen.getByRole("button", { name: /create an account/i }));
    await fill(user);
    await user.click(screen.getByRole("button", { name: /^sign up$/i }));
    expect(auth.signUp).toHaveBeenCalledWith("raman@test.dev", "secret123", "/today");
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/today"));
  });

  it("asks the user to confirm their email when Supabase requires it", async () => {
    const auth = loggedOut({ signUp: vi.fn().mockResolvedValue("confirm-email") });
    const { user } = renderWithProviders(<LoginForm />, auth);
    await user.click(screen.getByRole("button", { name: /create an account/i }));
    await fill(user);
    await user.click(screen.getByRole("button", { name: /^sign up$/i }));
    expect(await screen.findByRole("status")).toHaveTextContent(/check your email/i);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("requires a password of at least 6 characters", async () => {
    renderWithProviders(<LoginForm />, loggedOut());
    const password = screen.getByLabelText("Password");
    expect(password).toBeRequired();
    expect(password).toHaveAttribute("minLength", "6");
    expect(screen.getByLabelText(/email/i)).toHaveAttribute("type", "email");
  });

  it("can show and hide the password while typing it", async () => {
    const { user } = renderWithProviders(<LoginForm />);
    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");
    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await user.click(toggle);
    expect(password).toHaveAttribute("type", "text");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    await user.click(toggle);
    expect(password).toHaveAttribute("type", "password");
  });

  it("goes back to the invite link after logging in", async () => {
    navigation.search = "?next=%2Fjoin%2Ftok123";
    const auth = loggedOut();
    const { user } = renderWithProviders(<LoginForm />, auth);
    expect(screen.getByText(/log in or sign up to see what you share/i)).toBeInTheDocument();
    await fill(user);
    await user.click(screen.getByRole("button", { name: /^log in$/i }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/join/tok123"));
  });

  it("the confirmation email also brings a new user back to the invite", async () => {
    navigation.search = "?next=%2Fjoin%2Ftok123";
    const auth = loggedOut();
    const { user } = renderWithProviders(<LoginForm />, auth);
    await user.click(screen.getByRole("button", { name: /create an account/i }));
    await fill(user);
    await user.click(screen.getByRole("button", { name: /^sign up$/i }));
    expect(auth.signUp).toHaveBeenCalledWith("raman@test.dev", "secret123", "/join/tok123");
  });

  it("ignores a next link to another site", async () => {
    navigation.search = "?next=https%3A%2F%2Fevil.test";
    const auth = loggedOut();
    const { user } = renderWithProviders(<LoginForm />, auth);
    await fill(user);
    await user.click(screen.getByRole("button", { name: /^log in$/i }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/today"));
  });

  it("sends an already logged-in user straight to today", async () => {
    renderWithProviders(<LoginForm />, fakeAuth());
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/today"));
  });
});
