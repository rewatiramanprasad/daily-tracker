import { expect, fillLogin, logIn, test } from "./fixtures";

test("logged-out visitors are sent to the login page", async ({ page }) => {
  await page.goto("/expenses");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Welcome" })).toBeVisible();
});

test("a new user signs up and lands on Today @mobile", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "New here? Create an account" }).click();
  await page.getByLabel("Email").fill(`new-${Date.now()}@e2e.test`);
  await page.getByLabel("Password", { exact: true }).fill("e2e-pass-123");
  await page.getByRole("button", { name: "Sign up" }).click();

  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hi");
});

test("a wrong password shows an error and stays on login", async ({ page, mockUser }) => {
  const user = await mockUser("raman");
  await page.goto("/login");
  await fillLogin(page, { ...user, password: "not-my-password" });

  await expect(page.getByText("Invalid login credentials")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("the session survives a reload, and Log out ends it", async ({ page, mockUser }) => {
  await logIn(page, await mockUser("raman"));
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hi");

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/today");
  await expect(page).toHaveURL(/\/login$/);
});
