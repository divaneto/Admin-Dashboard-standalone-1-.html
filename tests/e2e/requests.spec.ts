import { test, expect } from "@playwright/test";
import { login, uniqueName, createProjectViaUi, OWNER_EMAIL } from "./helpers";

test.beforeEach(async ({ page }) => {
  await login(page);
});

test("manual request creation shows an audit trail: created by, then status changed by", async ({ page }) => {
  const projectName = uniqueName("E2E Request Project");
  await createProjectViaUi(page, projectName);

  await page.goto("/requests");
  await page.getByRole("button", { name: "+ New request" }).click();
  const message = uniqueName("Please review the scaffolding");
  await page.locator('select[name="project_id"]').selectOption({ label: projectName });
  await page.locator('[name="message"]').fill(message);
  await page.getByRole("button", { name: "Save request" }).click();
  await page.waitForURL("**/requests");

  const row = page.locator("li", { hasText: message });
  await expect(row).toBeVisible();
  await expect(row.getByText(`Created by ${OWNER_EMAIL}`)).toBeVisible();
  await expect(row.getByText("Status last changed by")).toHaveCount(0);

  await row.getByRole("button", { name: "Mark resolved" }).click();
  await expect(row.getByText(`Status last changed by ${OWNER_EMAIL}`)).toBeVisible();
  await expect(row.getByText("resolved")).toBeVisible();

  await row.getByRole("button", { name: "Reopen" }).click();
  await expect(row.getByText("open", { exact: true })).toBeVisible();
});
