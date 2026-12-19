import { randomUUID } from "node:crypto";
import { test as base, expect, type Page } from "@playwright/test";

export { expect };

const SUPABASE = `http://localhost:${process.env.E2E_SUPABASE_PORT ?? 54399}`;

export type MockUser = { email: string; password: string };

/** A brand-new account on the mock Supabase. Every test gets its own users, so tests
 *  can run in parallel and re-run against the same database without clashing. */
export const test = base.extend<{ mockUser: (name: string) => Promise<MockUser> }>({
  mockUser: async ({ request }, provide) => {
    await provide(async (name) => {
      const user = { email: `${name}-${randomUUID().slice(0, 8)}@e2e.test`, password: "e2e-pass-123" };
      const res = await request.post(`${SUPABASE}/auth/v1/signup`, { data: user });
      expect(res.ok(), await res.text()).toBe(true);
      return user;
    });
  },
});

/** Fill the login form on the page that's already open. */
export async function fillLogin(page: Page, user: MockUser) {
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Log in" }).click();
}

export async function logIn(page: Page, user: MockUser) {
  await page.goto("/login");
  await fillLogin(page, user);
  await expect(page).toHaveURL(/\/today$/);
}
