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

test("Raman invites Adarsh, Adarsh joins and pays, Raman confirms", async ({
  browser,
  mockUser,
}) => {
  const raman = await phone(browser, await mockUser("raman"));
  await setName(raman, "Raman");

  // Raman pays ₹600 for dinner, Adarsh's share is ₹300.
  await raman.goto("/expenses");
  await raman.getByPlaceholder("0").fill("600");
  await raman.getByLabel("All categories").selectOption({ label: "Dinner" });
  await raman.getByLabel(/Split with friends/).check();
  await raman.getByLabel("Friend's name").fill("Adarsh");
  await raman.getByRole("button", { name: "Add friend" }).click();
  await raman.getByRole("button", { name: "Add expense" }).click();
  await expect(raman.getByRole("list", { name: "Expenses", exact: true })).toContainText("Adarsh owes ₹300.00");

  // Raman creates an invite link (normally sent on WhatsApp).
  await raman.goto("/split");
  await raman.getByRole("button", { name: "Invite Adarsh to the app" }).click();
  const whatsapp = raman.getByRole("link", { name: "Send invite on WhatsApp" });
  const message = decodeURIComponent(new URL((await whatsapp.getAttribute("href"))!).search);
  const invite = new URL(message.match(/https?:\/\/\S+\/join\/\S+/)![0]);

  // Adarsh opens the link logged out, is asked to log in, then comes back to it.
  const adarshUser = await mockUser("adarsh");
  const adarsh = await (await browser.newContext()).newPage();
  await adarsh.goto(invite.pathname);
  await expect(adarsh).toHaveURL(/\/login\?next=/);
  await expect(adarsh.getByText("A friend invited you")).toBeVisible();
  await fillLogin(adarsh, adarshUser);

  await expect(adarsh.getByRole("heading", { name: "Raman wants to split with you" })).toBeVisible();
  await expect(adarsh.getByText("₹300.00")).toBeVisible();
  await adarsh.getByRole("button", { name: "Accept and connect" }).click();
  await expect(adarsh).toHaveURL(/\/split$/);

  // Adarsh sees what he owes Raman and says he paid.
  await expect(adarsh.getByText("You owe Raman ₹300.00 overall")).toBeVisible();
  await adarsh.getByRole("button", { name: "I've already paid" }).click();
  await adarsh.getByLabel("UPI ref / UTR (optional)").fill("432112345678");
  await adarsh.getByRole("button", { name: "Yes, I've paid ₹300.00" }).click();
  await expect(adarsh.getByText("Waiting for Raman to confirm ₹300.00")).toBeVisible();

  // Raman sees the claim and confirms it.
  await raman.reload();
  await expect(raman.getByText("✓ Connected")).toBeVisible();
  await expect(raman.getByText("Adarsh says they paid you ₹300.00")).toBeVisible();
  await expect(raman.getByText("UPI ref: 432112345678")).toBeVisible();
  await raman.getByRole("button", { name: "Confirm, I got it ✓" }).click();
  await expect(raman.getByText("All paid up for this period.")).toBeVisible();

  // And Adarsh is square too.
  await adarsh.reload();
  await expect(adarsh.getByText("You're all square 🤝")).toBeVisible();

  // The link worked once; it can't be used again.
  await adarsh.goto(invite.pathname);
  await expect(
    adarsh.getByRole("heading", { name: "This invite has expired or was already used" }),
  ).toBeVisible();
});
