import { expect, logIn, test } from "./fixtures";

test("add an expense, see it listed, undo a delete, then delete it", async ({ page, mockUser }) => {
  await logIn(page, await mockUser("raman"));
  await page.goto("/expenses");

  await page.getByPlaceholder("0").fill("240");
  await page.getByLabel("All categories").selectOption({ label: "Lunch" });
  await page.getByLabel("Note (optional)").fill("Thali at office");
  await page.getByRole("button", { name: "Add expense" }).click();

  const list = page.getByRole("list", { name: "Expenses", exact: true });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText("Lunch");
  await expect(list).toContainText("Thali at office");
  await expect(list).toContainText("₹240.00");

  // Delete hides it at once and offers Undo.
  await page.getByRole("button", { name: "Delete ₹240.00 expense" }).click();
  await expect(page.getByText("No expenses this month")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(1);

  // Without Undo it's really gone, even after a reload.
  // The DELETE is only sent once the Undo toast times out, so wait for it to finish.
  const deleted = page.waitForResponse(
    (r) => r.request().method() === "DELETE" && r.url().includes("/v1/expenses/"),
    { timeout: 15_000 },
  );
  await page.getByRole("button", { name: "Delete ₹240.00 expense" }).click();
  expect((await deleted).ok()).toBe(true);
  await page.reload();
  await expect(page.getByText("No expenses this month")).toBeVisible();
});

test("split an expense and mark the friend's share paid", async ({ page, mockUser }) => {
  await logIn(page, await mockUser("raman"));
  await page.goto("/expenses");

  await page.getByPlaceholder("0").fill("900");
  await page.getByLabel("All categories").selectOption({ label: "Dinner" });
  await page.getByLabel(/Split with friends/).check();
  await page.getByLabel("Friend's name").fill("Adarsh");
  await page.getByRole("button", { name: "Add friend" }).click();
  await page.getByRole("button", { name: "Add expense" }).click();

  await expect(page.getByRole("list", { name: "Expenses", exact: true })).toContainText("Adarsh owes ₹450.00");

  await page.goto("/split");
  const owed = page.getByRole("list", { name: "What Adarsh owes" });
  await expect(owed).toContainText("Dinner");
  await expect(owed).toContainText("₹450.00");

  await owed.getByRole("button", { name: /^Mark .* as paid$/ }).click();
  await expect(owed).toContainText("Paid ✓");
  await expect(page.getByText("All paid up for this period.")).toBeVisible();
});

test("add an expense from the phone's quick-add button @mobile", async ({
  page,
  mockUser,
  isMobile,
}) => {
  test.skip(!isMobile, "The quick-add button is only on phones");
  await logIn(page, await mockUser("raman"));

  await page.getByRole("button", { name: "Quick add" }).click();
  await page.getByRole("dialog").getByRole("link", { name: /Add expense/ }).click();
  await expect(page).toHaveURL(/\/expenses$/);

  await page.getByPlaceholder("0").fill("35");
  await page.getByLabel("All categories").selectOption({ label: "Metro" });
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByRole("list", { name: "Expenses", exact: true })).toContainText("₹35.00");
});
