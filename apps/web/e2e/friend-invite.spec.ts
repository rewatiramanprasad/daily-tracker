import type { Browser, Page } from "@playwright/test";
import { expect, fillLogin, logIn, test, type MockUser } from "./fixtures";

/** Each person gets their own browser context: separate storage, like two phones. */
async function phone(browser: Browser, user: MockUser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await logIn(page, user);
  return page;
}

async function setName(page: Page, name: string) {
  await page.goto("/settings");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
}

test("Raman invites Perla, Perla joins and pays, Raman confirms", async ({
  browser,
  mockUser,
}) => {
  const raman = await phone(browser, await mockUser("raman"));
  await setName(raman, "Raman");

  // Raman pays ₹600 for dinner, Perla's share is ₹300.
  await raman.goto("/expenses");
  await raman.getByPlaceholder("0").fill("600");
  await raman.getByLabel("All categories").selectOption({ label: "Dinner" });
  await raman.getByLabel(/Split with friends/).check();
  await raman.getByLabel("Friend's name").fill("Perla");
  await raman.getByRole("button", { name: "Add friend" }).click();
  await raman.getByRole("button", { name: "Add expense" }).click();
  await expect(raman.getByRole("list", { name: "Expenses", exact: true })).toContainText("Perla owes ₹300.00");

  // Raman creates an invite link (normally sent on WhatsApp).
  await raman.goto("/split");
  await raman.getByRole("button", { name: "Invite Perla to the app" }).click();
  const whatsapp = raman.getByRole("link", { name: "Send invite on WhatsApp" });
  const message = decodeURIComponent(new URL((await whatsapp.getAttribute("href"))!).search);
  const invite = new URL(message.match(/https?:\/\/\S+\/join\/\S+/)![0]);

  // Perla opens the link logged out, is asked to log in, then comes back to it.
  const perlaUser = await mockUser("perla");
  const perla = await (await browser.newContext()).newPage();
  await perla.goto(invite.pathname);
  await expect(perla).toHaveURL(/\/login\?next=/);
  await expect(perla.getByText("A friend invited you")).toBeVisible();
  await fillLogin(perla, perlaUser);

  await expect(perla.getByRole("heading", { name: "Raman wants to split with you" })).toBeVisible();
  await expect(perla.getByText("₹300.00")).toBeVisible();
  await perla.getByRole("button", { name: "Accept and connect" }).click();
  await expect(perla).toHaveURL(/\/split$/);

  // Perla sees what they owe Raman and says they paid.
  await expect(perla.getByText("You owe Raman ₹300.00 overall")).toBeVisible();
  await perla.getByRole("button", { name: "I've already paid" }).click();
  await perla.getByLabel("UPI ref / UTR (optional)").fill("432112345678");
  await perla.getByRole("button", { name: "Yes, I've paid ₹300.00" }).click();
  await expect(perla.getByText("Waiting for Raman to confirm ₹300.00")).toBeVisible();

  // Raman sees the claim and confirms it.
  await raman.reload();
  await expect(raman.getByText("✓ Connected")).toBeVisible();
  await expect(raman.getByText("Perla says they paid you ₹300.00")).toBeVisible();
  await expect(raman.getByText("UPI ref: 432112345678")).toBeVisible();
  await raman.getByRole("button", { name: "Confirm, I got it ✓" }).click();
  await expect(raman.getByText("All paid up for this period.")).toBeVisible();

  // And Perla is square too.
  await perla.reload();
  await expect(perla.getByText("You're all square 🤝")).toBeVisible();

  // The link worked once; it can't be used again.
  await perla.goto(invite.pathname);
  await expect(
    perla.getByRole("heading", { name: "This invite has expired or was already used" }),
  ).toBeVisible();
});
