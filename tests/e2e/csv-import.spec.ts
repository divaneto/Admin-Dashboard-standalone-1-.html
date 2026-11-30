import { test, expect } from "@playwright/test";
import path from "path";
import fs from "fs/promises";
import os from "os";
import { login, uniqueName } from "./helpers";

test.beforeEach(async ({ page }) => {
  await login(page);
});

test("import CSV: preview classifies rows, then confirming creates only the new ones", async ({ page }) => {
  const freshName = uniqueName("CSV Imported Contact");
  const csv = `Name,Company,Role,Email,Phone,Notes\n${freshName},Acme Ltd,Manager,${freshName.replace(/\s+/g, ".")}@example.test,0871234567,Imported via CSV\n`;
  const filePath = path.join(os.tmpdir(), `him-crm-import-${Date.now()}.csv`);
  await fs.writeFile(filePath, csv, "utf8");

  await page.goto("/contacts");
  await page.getByRole("button", { name: "⬆ Import CSV" }).click();
  await page.setInputFiles('input[type="file"]', filePath);
  await page.getByRole("button", { name: "Preview import" }).click();

  await expect(page.getByText("1 new")).toBeVisible();
  await expect(page.getByText("0 duplicate")).toBeVisible();
  await expect(page.getByText("0 invalid")).toBeVisible();
  await expect(page.getByText(freshName)).toBeVisible();

  await page.getByRole("button", { name: /Import 1 record/ }).click();
  await page.waitForURL("**/contacts");
  await expect(page.getByText(freshName)).toBeVisible();

  await fs.unlink(filePath).catch(() => {});
});

test("import CSV: a row missing the required field is skipped as invalid", async ({ page }) => {
  const csv = `Name,Company,Role,Email,Phone,Notes\n,Acme Ltd,,,,\n`;
  const filePath = path.join(os.tmpdir(), `him-crm-import-invalid-${Date.now()}.csv`);
  await fs.writeFile(filePath, csv, "utf8");

  await page.goto("/contacts");
  await page.getByRole("button", { name: "⬆ Import CSV" }).click();
  await page.setInputFiles('input[type="file"]', filePath);
  await page.getByRole("button", { name: "Preview import" }).click();

  await expect(page.getByText("1 invalid")).toBeVisible();
  await expect(page.getByText("0 new")).toBeVisible();
  const importButton = page.getByRole("button", { name: /Import 0 records/ });
  await expect(importButton).toBeDisabled();

  await fs.unlink(filePath).catch(() => {});
});
