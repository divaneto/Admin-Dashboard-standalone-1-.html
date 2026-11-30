import { test, expect } from "@playwright/test";
import { login, uniqueName, field } from "./helpers";

test.beforeEach(async ({ page }) => {
  await login(page);
});

test("add an account, then delete it", async ({ page }) => {
  await page.goto("/team");
  const email = `${uniqueName("teammate")}@example.test`.toLowerCase();

  // Scoped to the "Add account" form — /team also has a "password" field
  // in the separate "Change my password" form below it.
  const addForm = page.locator("form", { has: page.getByRole("button", { name: "Add account" }) });
  await field(addForm, "email").fill(email);
  await field(addForm, "password").fill("teammate-password-1");
  await page.getByRole("button", { name: "Add account" }).click();
  await page.waitForURL("**/team");
  await expect(page.getByText(email)).toBeVisible();

  const row = page.locator("tr", { hasText: email });
  page.once("dialog", (d) => d.accept());
  await row.getByRole("button", { name: "✕ Delete" }).click();
  await expect(page.getByText(email)).toHaveCount(0);
});

test("adding a duplicate email shows an error instead of a second account", async ({ page }) => {
  await page.goto("/team");
  const email = `${uniqueName("dupe")}@example.test`.toLowerCase();
  const addForm = () => page.locator("form", { has: page.getByRole("button", { name: "Add account" }) });
  await field(addForm(), "email").fill(email);
  await field(addForm(), "password").fill("password-123");
  await page.getByRole("button", { name: "Add account" }).click();
  await page.waitForURL("**/team");

  await field(addForm(), "email").fill(email);
  await field(addForm(), "password").fill("password-123");
  await page.getByRole("button", { name: "Add account" }).click();
  await page.waitForURL(/\/team\?error=email_in_use/);
  await expect(page.getByText("That email already has an account.")).toBeVisible();
});

test("cannot delete the last remaining account", async ({ page }) => {
  await page.goto("/team");
  // Remove every OTHER account (this suite's owner@test.local account must
  // survive — other specs in this run log in as it), so we end on exactly
  // one: the owner.
  let others = page.locator("table tbody tr").filter({ hasNotText: "owner@test.local" });
  while ((await others.count()) > 0) {
    page.once("dialog", (d) => d.accept());
    await others.first().getByRole("button", { name: "✕ Delete" }).click();
    await page.waitForLoadState("networkidle");
    others = page.locator("table tbody tr").filter({ hasNotText: "owner@test.local" });
  }
  await expect(page.locator("table tbody tr")).toHaveCount(1);

  page.once("dialog", (d) => d.accept());
  await page.locator("table tbody tr").first().getByRole("button", { name: "✕ Delete" }).click();
  await page.waitForURL(/\/team\?error=last_account/);
  await expect(page.getByText("Can't delete the last remaining account.")).toBeVisible();
  await expect(page.locator("table tbody tr")).toHaveCount(1);
  await expect(page.getByText("owner@test.local")).toBeVisible();
});

test("changing your own password lets you log in with the new one", async ({ page }) => {
  // Restore the shared owner password afterwards — other spec files in
  // this run log in as owner@test.local with the original password.
  await page.goto("/team");
  const newPasswordForm = page.locator("form", { has: page.getByRole("button", { name: "Update password" }) });
  await newPasswordForm.locator('[name="password"]').fill("brand-new-password-1");
  await newPasswordForm.getByRole("button", { name: "Update password" }).click();
  await page.waitForURL("**/team");

  await page.getByRole("button", { name: "↩️ Sign out" }).click();
  await page.waitForURL("**/login");
  await field(page, "email").fill("owner@test.local");
  await field(page, "password").fill("brand-new-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/projects");

  // Restore for the rest of the suite.
  await page.goto("/team");
  const restoreForm = page.locator("form", { has: page.getByRole("button", { name: "Update password" }) });
  await restoreForm.locator('[name="password"]').fill("owner-test-password-1");
  await restoreForm.getByRole("button", { name: "Update password" }).click();
  await page.waitForURL("**/team");
});
