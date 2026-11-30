import { test, expect } from "@playwright/test";
import JSZip from "jszip";
import { login, uniqueName, createProjectViaUi, modal, field } from "./helpers";

test.beforeEach(async ({ page }) => {
  await login(page);
});

test("project ZIP export contains the structured CSVs for every record type", async ({ page }) => {
  const projectName = uniqueName("E2E Export Project");
  await createProjectViaUi(page, projectName);

  // Give it one task so at least one per-type CSV has a data row.
  await page.getByRole("button", { name: "+ Add record" }).click();
  await modal(page, "Add record").getByRole("button", { name: "Task" }).click();
  const addModal = modal(page, "Add record");
  const taskTitle = uniqueName("Exported task");
  await field(addModal, "title").fill(taskTitle);
  await addModal.getByRole("button", { name: "Save record" }).click();
  await expect(page.getByText(taskTitle)).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "⬇ Export project" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.zip$/);

  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    stream.on("data", (c) => chunks.push(c as Buffer));
    stream.on("end", () => resolve());
    stream.on("error", reject);
  });
  const buffer = Buffer.concat(chunks);
  expect(buffer.slice(0, 2).toString()).toBe("PK"); // real zip signature, not an error page

  const zip = await JSZip.loadAsync(buffer);
  const names = Object.keys(zip.files);
  expect(names).toContain("project.csv");
  expect(names).toContain("tasks.csv");
  expect(names).toContain("README.txt");
  for (const table of [
    "enquiries",
    "quotations",
    "variations",
    "stage_payments",
    "tasks",
    "documents",
    "site_photos",
    "communications",
  ]) {
    expect(names).toContain(`${table}.csv`);
  }

  const tasksCsv = await zip.file("tasks.csv")!.async("string");
  expect(tasksCsv).toContain(taskTitle);

  const projectCsv = await zip.file("project.csv")!.async("string");
  expect(projectCsv).toContain(projectName);
});

test("CSV export downloads for contacts, suppliers and projects registers", async ({ page }) => {
  for (const { path: href, name } of [
    { path: "/contacts", name: "contacts" },
    { path: "/suppliers", name: "suppliers" },
    { path: "/projects", name: "projects" },
  ]) {
    await page.goto(href);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "⬇ Export CSV" }).click(),
    ]);
    expect(download.suggestedFilename().toLowerCase()).toContain(name === "projects" ? "project" : name.slice(0, -1));
  }
});
