import { test, expect } from "@playwright/test";
import { login, uniqueName, createProjectViaUi, modal, field } from "./helpers";

// One title field per record type (RECORD_TYPE_ORDER order), matching
// lib/recordTypes.ts, plus the button label the AddRecordFlow type-picker shows.
const RECORD_TYPES: { typeKey: string; pickerLabel: string; titleField: string; editHeading: string }[] = [
  { typeKey: "enquiry", pickerLabel: "Enquiry", titleField: "title", editHeading: "Edit enquiry" },
  { typeKey: "quotation", pickerLabel: "Quotation", titleField: "title", editHeading: "Edit quotation" },
  { typeKey: "variation", pickerLabel: "Variation", titleField: "title", editHeading: "Edit variation" },
  { typeKey: "stage_payment", pickerLabel: "Stage payment", titleField: "payment_stage", editHeading: "Edit stage payment" },
  { typeKey: "task", pickerLabel: "Task", titleField: "title", editHeading: "Edit task" },
  { typeKey: "document", pickerLabel: "Document", titleField: "title", editHeading: "Edit document" },
  { typeKey: "site_photo", pickerLabel: "Site photo", titleField: "title", editHeading: "Edit site photo" },
  { typeKey: "communication", pickerLabel: "Communication", titleField: "subject", editHeading: "Edit communication" },
];

test.beforeEach(async ({ page }) => {
  await login(page);
});

test.describe("Projects", () => {
  test("create, edit and delete a project", async ({ page }) => {
    const name = uniqueName("E2E Project");
    await createProjectViaUi(page, name);
    await expect(page.getByRole("heading", { name })).toBeVisible();

    await page.getByRole("button", { name: "✎ Edit project" }).click();
    const editModal = modal(page, "Edit project");
    await field(editModal, "project_name").fill(`${name} (renamed)`);
    await field(editModal, "contract_value").fill("4321");
    await editModal.getByRole("button", { name: "Save record" }).click();
    await expect(page.getByRole("heading", { name: `${name} (renamed)` })).toBeVisible();
    await expect(page.getByText("€4,321.00")).toBeVisible();

    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "✕ Delete project" }).click();
    await page.waitForURL("**/projects");
    await expect(page.getByText(`${name} (renamed)`)).toHaveCount(0);
  });

  test("duplicate project copies fields but not linked records", async ({ page }) => {
    const name = uniqueName("E2E Dup Source");
    const url = await createProjectViaUi(page, name);
    await page.getByRole("button", { name: "+ Add record" }).click();
    await page.getByRole("button", { name: "Task" }).click();
    const addModal = modal(page, "Add record");
    await field(addModal, "title").fill("A task on the original");
    await addModal.getByRole("button", { name: "Save record" }).click();
    await page.waitForURL(url);

    await page.getByRole("button", { name: "⧉ Duplicate project" }).click();
    await page.waitForURL(/\/projects\/[0-9a-f-]+$/);
    await expect(page).not.toHaveURL(url);
    await expect(page.getByRole("heading", { name: `${name} (copy)` })).toBeVisible();
    await expect(page.getByText("No records yet")).toBeVisible();
  });
});

for (const rt of RECORD_TYPES) {
  test.describe(`Record type: ${rt.typeKey}`, () => {
    test(`create, edit and delete a ${rt.typeKey}`, async ({ page }) => {
      const projectName = uniqueName(`E2E ${rt.typeKey} Project`);
      await createProjectViaUi(page, projectName);

      await page.getByRole("button", { name: "+ Add record" }).click();
      // AddRecordFlow's type-picker buttons have extra descriptive text
      // after the label ("Enquiry" + "Add a enquiry record"), so this is a
      // substring match, not exact — same as the "Task" picker click below.
      await modal(page, "Add record").getByRole("button", { name: rt.pickerLabel }).click();
      const addModal = modal(page, "Add record");
      const title = uniqueName(`${rt.typeKey} title`);
      await field(addModal, rt.titleField).fill(title);
      await addModal.getByRole("button", { name: "Save record" }).click();

      await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+$/);
      await expect(page.getByText(title)).toBeVisible();

      // Edit
      const row = page.locator("li", { hasText: title });
      await row.getByRole("button", { name: "✎ Edit" }).click();
      const editModal = modal(page, rt.editHeading);
      const updatedTitle = `${title} (edited)`;
      await field(editModal, rt.titleField).fill(updatedTitle);
      await editModal.getByRole("button", { name: "Save record" }).click();
      await expect(page.getByText(updatedTitle)).toBeVisible();
      await expect(page.getByText(title, { exact: true })).toHaveCount(0);

      // Delete
      const updatedRow = page.locator("li", { hasText: updatedTitle });
      page.once("dialog", (d) => d.accept());
      await updatedRow.getByRole("button", { name: "✕ Delete" }).click();
      await expect(page.getByText(updatedTitle)).toHaveCount(0);
    });
  });
}

test("changing a record's status is reflected immediately and persists on reload", async ({ page }) => {
  const projectName = uniqueName("E2E Status Project");
  await createProjectViaUi(page, projectName);
  await page.getByRole("button", { name: "+ Add record" }).click();
  await modal(page, "Add record").getByRole("button", { name: "Task" }).click();
  const addModal = modal(page, "Add record");
  const title = uniqueName("Status task");
  await field(addModal, "title").fill(title);
  await addModal.getByRole("button", { name: "Save record" }).click();

  const row = page.locator("li", { hasText: title });
  await row.locator("select").selectOption("Done");
  await page.waitForTimeout(500); // server action round-trip (useTransition)
  await page.reload();
  await expect(page.locator("li", { hasText: title }).locator("select")).toHaveValue("Done");
});
