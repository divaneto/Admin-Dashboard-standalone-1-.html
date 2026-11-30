import { Page, Locator } from "@playwright/test";

export const OWNER_EMAIL = "owner@test.local";
export const OWNER_PASSWORD = "owner-test-password-1";

// The app's form labels aren't wired to their inputs via htmlFor/id (plain
// sibling <label>/<input>), so name-based locators are used throughout
// instead of getByLabel.
export function field(scope: Page | Locator, name: string): Locator {
  return scope.locator(`[name="${name}"]`);
}

export async function login(page: Page, email = OWNER_EMAIL, password = OWNER_PASSWORD): Promise<void> {
  await page.goto("/login");
  await field(page, "email").fill(email);
  await field(page, "password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/projects");
}

export function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** The currently open ModalTrigger/ImportButton overlay, keyed by its heading text. */
export function modal(page: Page, title: string): Locator {
  return page.locator("div.fixed.inset-0").filter({ has: page.getByRole("heading", { name: title }) });
}

/** Creates a project from the Projects page UI and returns its detail-page URL. */
export async function createProjectViaUi(page: Page, name: string): Promise<string> {
  await page.goto("/projects");
  await page.getByRole("button", { name: "+ New project" }).click();
  const m = modal(page, "New project");
  await field(m, "project_name").fill(name);
  await m.getByRole("button", { name: "Save record" }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]+$/);
  return page.url();
}

export async function acceptNextConfirm(page: Page): Promise<void> {
  page.once("dialog", (dialog) => dialog.accept());
}
