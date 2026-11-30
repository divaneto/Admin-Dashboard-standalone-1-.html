import { test, expect } from "@playwright/test";
import { field, login, OWNER_EMAIL, OWNER_PASSWORD } from "./helpers";

test.describe("Login", () => {
  test("redirects an unauthenticated visitor to /login", async ({ page }) => {
    await page.goto("/projects");
    await page.waitForURL("**/login");
  });

  test("rejects an incorrect password with an error banner, no session set", async ({ page }) => {
    await page.goto("/login");
    await field(page, "email").fill(OWNER_EMAIL);
    await field(page, "password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/login\?error=1/);
    await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  });

  test("logs in with OWNER_EMAIL/OWNER_PASSWORD (bootstrapping the first account) and can log out", async ({
    page,
  }) => {
    await login(page);
    await expect(page).toHaveURL(/\/projects$/);
    // Not getByText: Next's accessibility route-announcer div duplicates
    // this same text off-screen, which is a strict-mode violation.
    await expect(page.getByRole("heading", { name: "Project workspace" })).toBeVisible();

    await page.getByRole("button", { name: "↩️ Sign out" }).click();
    await page.waitForURL("**/login");

    // Session cookie is really gone, not just a client-side redirect.
    await page.goto("/projects");
    await page.waitForURL("**/login");
  });
});
