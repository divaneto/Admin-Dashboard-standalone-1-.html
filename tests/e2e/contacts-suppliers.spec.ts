import { test, expect } from "@playwright/test";
import { login, uniqueName, createProjectViaUi, modal, field } from "./helpers";

test.beforeEach(async ({ page }) => {
  await login(page);
});

test("contact CRUD on the Contacts page", async ({ page }) => {
  await page.goto("/contacts");
  const name = uniqueName("E2E Contact");

  await page.getByRole("button", { name: "+ New record" }).click();
  const addModal = modal(page, "New contact");
  await field(addModal, "name").fill(name);
  await field(addModal, "email").fill("e2e-contact@example.test");
  await addModal.getByRole("button", { name: "Save record" }).click();
  await page.waitForURL("**/contacts");
  await expect(page.getByText(name)).toBeVisible();

  const row = page.locator("tr", { hasText: name });
  await row.getByRole("button", { name: "✎ Edit" }).click();
  const editModal = modal(page, "Edit contact");
  const renamed = `${name} (renamed)`;
  await field(editModal, "name").fill(renamed);
  await editModal.getByRole("button", { name: "Save record" }).click();
  await expect(page.getByText(renamed)).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await page.locator("tr", { hasText: renamed }).getByRole("button", { name: "✕ Delete" }).click();
  await expect(page.getByText(renamed)).toHaveCount(0);
});

test("supplier CRUD on the Suppliers & trades page", async ({ page }) => {
  await page.goto("/suppliers");
  const name = uniqueName("E2E Supplier");

  await page.getByRole("button", { name: "+ New subcontractor / supplier" }).click();
  const addModal = modal(page, "New subcontractor / supplier");
  await field(addModal, "company_name").fill(name);
  await addModal.getByRole("button", { name: "Save record" }).click();
  await page.waitForURL("**/suppliers");
  await expect(page.getByText(name)).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await page.locator("tr", { hasText: name }).getByRole("button", { name: "✕ Delete" }).click();
  await expect(page.getByText(name)).toHaveCount(0);
});

test("linking a contact and a supplier to a project, then unlinking", async ({ page }) => {
  const contactName = uniqueName("E2E Linkable Contact");
  const supplierName = uniqueName("E2E Linkable Supplier");

  await page.goto("/contacts");
  await page.getByRole("button", { name: "+ New record" }).click();
  await field(modal(page, "New contact"), "name").fill(contactName);
  await modal(page, "New contact").getByRole("button", { name: "Save record" }).click();
  await page.waitForURL("**/contacts");

  await page.goto("/suppliers");
  await page.getByRole("button", { name: "+ New subcontractor / supplier" }).click();
  await field(modal(page, "New subcontractor / supplier"), "company_name").fill(supplierName);
  await modal(page, "New subcontractor / supplier").getByRole("button", { name: "Save record" }).click();
  await page.waitForURL("**/suppliers");

  await createProjectViaUi(page, uniqueName("E2E People Project"));

  const contactsCard = page.locator(".card", { has: page.getByRole("heading", { name: "Contacts" }) });
  await contactsCard.locator('select[name="contact_id"]').selectOption({ label: contactName });
  await contactsCard.getByRole("button", { name: "+ Link contact" }).click();
  await expect(page.getByText(contactName)).toBeVisible();

  const staffCard = page.locator(".card", { has: page.getByRole("heading", { name: "Staff on site" }) });
  await staffCard.locator('select[name="supplier_id"]').selectOption({ label: supplierName });
  await staffCard.getByRole("button", { name: "+ Link subcontractor" }).click();
  await expect(page.getByText(supplierName)).toBeVisible();

  await contactsCard.locator("li", { hasText: contactName }).getByRole("button", { name: "Unlink" }).click();
  await expect(contactsCard.locator("li", { hasText: contactName })).toHaveCount(0);
});

test("linking a company employee to a project, then unlinking", async ({ page }) => {
  const employeeName = uniqueName("E2E Linkable Employee");

  await page.goto("/employees");
  await page.getByRole("button", { name: "+ New employee" }).click();
  await field(modal(page, "New employee"), "full_name").fill(employeeName);
  await modal(page, "New employee").getByRole("button", { name: "Save record" }).click();
  await page.waitForURL("**/employees");

  await createProjectViaUi(page, uniqueName("E2E Staff Project"));

  const staffCard = page.locator(".card", { has: page.getByRole("heading", { name: "Staff on site" }) });
  await staffCard.locator('select[name="employee_id"]').selectOption({ label: employeeName });
  await staffCard.getByRole("button", { name: "+ Link employee" }).click();
  await expect(page.getByText(employeeName)).toBeVisible();

  await staffCard.locator("li", { hasText: employeeName }).getByRole("button", { name: "Unlink" }).click();
  await expect(staffCard.locator("li", { hasText: employeeName })).toHaveCount(0);
});
