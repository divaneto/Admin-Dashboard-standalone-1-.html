import { test, expect } from "@playwright/test";
import { login } from "./helpers";

// A phone-sized viewport on Chromium (the only browser installed in this
// sandbox). Not devices["iPhone 13"] directly — that preset also sets
// defaultBrowserType: "webkit", which this environment doesn't have.
test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  userAgent:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
});

test.describe("Mobile viewport", () => {
  test("the dashboard shell starts with the sidebar collapsed and no horizontal overflow", async ({ page }) => {
    await login(page);
    // Not getByText: Next's accessibility route-announcer div duplicates
    // this same text off-screen, which is a strict-mode violation.
    await expect(page.getByRole("heading", { name: "Project workspace" })).toBeVisible();

    // The nav sidebar is translated off-screen at mobile widths until opened.
    const aside = page.locator("aside");
    await expect(aside).toHaveClass(/-translate-x-full/);

    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(hasHorizontalScroll).toBe(false);
  });

  test("the hamburger menu opens and closes the sidebar", async ({ page }) => {
    await login(page);

    await page.getByRole("button", { name: "Open menu" }).click();
    const aside = page.locator("aside");
    await expect(aside).toHaveClass(/translate-x-0/);
    // Scoped to the sidebar: "Projects" alone also substring-matches the
    // "All projects" filter pill in the main content.
    await expect(aside.getByRole("link", { name: "Projects" })).toBeVisible();

    // Tapping a nav link navigates and auto-closes the sidebar.
    await aside.getByRole("link", { name: "Contacts" }).click();
    await page.waitForURL("**/contacts");
    await expect(aside).toHaveClass(/-translate-x-full/);
  });

  test("tapping the scrim behind the open sidebar closes it", async ({ page }) => {
    await login(page);
    await page.getByRole("button", { name: "Open menu" }).click();
    // The drawer itself is 256px wide (w-64) and sits in front of the scrim
    // (z-40 vs z-30), so the click must land to its right to actually hit
    // the scrim and not the drawer's own content.
    await page.locator("div.fixed.inset-0.z-30").click({ position: { x: 370, y: 20 } });
    await expect(page.locator("aside")).toHaveClass(/-translate-x-full/);
  });

  test("key pages render without horizontal overflow at a phone width", async ({ page }) => {
    await login(page);
    for (const path of ["/projects", "/contacts", "/suppliers", "/requests", "/team"]) {
      await page.goto(path);
      const hasHorizontalScroll = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
      );
      expect.soft(hasHorizontalScroll, `${path} should not cause horizontal page scroll on mobile`).toBe(false);
    }
  });
});
