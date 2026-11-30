import { test, expect } from "@playwright/test";
import { login, uniqueName, createProjectViaUi } from "./helpers";

test("creating a share link, then exercising the public share page as a logged-out visitor", async ({
  page,
  browser,
}) => {
  await login(page);

  const projectName = uniqueName("E2E Share Project");
  const contractValue = "987654.32"; // a very distinctive amount to grep for
  await createProjectViaUi(page, projectName);
  await page.getByRole("button", { name: "✎ Edit project" }).click();
  await page.locator('[name="contract_value"]').fill(contractValue);
  await page.locator('[name="scope_notes"]').fill("Internal scope notes, visible to owner only in spirit");
  await page.getByRole("button", { name: "Save record" }).click();
  await expect(page.getByRole("heading", { name: projectName })).toBeVisible();
  // The edit redirects to a freshly-loaded page; give it a beat to finish
  // hydrating before driving the (client-side) Share links form below.
  await page.waitForLoadState("networkidle");

  const shareCard = page.locator(".card", { has: page.getByRole("heading", { name: "Share links" }) });
  await shareCard.locator('[name="recipient_name"]').fill("Jane Client");
  await shareCard.locator('[name="recipient_email"]').fill("jane-client@example.test");
  await shareCard.getByRole("button", { name: "🔗 Create link" }).click();
  await expect(shareCard.getByText("Jane Client")).toBeVisible();

  const linkRow = shareCard.locator("li", { hasText: "Jane Client" });
  const shareUrlText = await linkRow.locator(".truncate.text-xs.text-gray-500").innerText();
  const token = shareUrlText.split("/share/")[1];
  expect(token).toBeTruthy();

  // Exercise the public page in a completely separate, unauthenticated
  // browser context — no cookies shared with the owner's session.
  const visitorContext = await browser.newContext();
  const visitorPage = await visitorContext.newPage();
  await visitorPage.goto(`/share/${token}`);
  await expect(visitorPage.getByRole("heading", { name: projectName })).toBeVisible();

  const html = await visitorPage.content();
  // The whole point: financial data must be genuinely ABSENT from the
  // rendered HTML, not merely hidden by CSS — grep the raw document.
  expect(html).not.toContain(contractValue);
  expect(html).not.toContain("987,654.32");
  expect(html).not.toMatch(/contract.value/i);
  expect(html).not.toContain("€"); // no currency figure of any kind on this page

  // Identity is locked to the link's own recipient — no name/email field
  // for the visitor to edit.
  await expect(visitorPage.getByText("Submitting as")).toBeVisible();
  await expect(visitorPage.getByText("Jane Client")).toBeVisible();
  await expect(visitorPage.locator('[name="requester_name"]')).toHaveCount(0);
  await expect(visitorPage.locator('[name="name"]')).toHaveCount(0);
  await expect(visitorPage.locator('[name="email"]')).toHaveCount(0);

  await visitorPage.locator('[name="message"]').fill("Could you check the gutter on the west side?");
  await visitorPage.getByRole("button", { name: "Send" }).click();
  await visitorPage.waitForURL(/\?sent=1$/);
  await expect(visitorPage.getByText("Thanks — your message has been sent.")).toBeVisible();

  await visitorContext.close();

  // Back as the owner: the request shows up under Requests, attributed to
  // the link's recipient, not anything the visitor could have typed.
  await page.goto("/requests");
  const requestRow = page.locator("li", { hasText: "Could you check the gutter on the west side?" });
  await expect(requestRow).toBeVisible();
  // "Jane Client" legitimately appears twice in this row (the requester
  // line and "Created by" in the audit trail) — getByText would be a
  // strict-mode violation, so just confirm it shows up at all.
  await expect(requestRow.getByText("Jane Client").first()).toBeVisible();
});

test("a revoked share link's public page is no longer available", async ({ page, browser }) => {
  await login(page);
  const projectName = uniqueName("E2E Revoke Project");
  await createProjectViaUi(page, projectName);

  const shareCard = page.locator(".card", { has: page.getByRole("heading", { name: "Share links" }) });
  await shareCard.locator('[name="recipient_name"]').fill("Revoke Me");
  await shareCard.locator('[name="recipient_email"]').fill("revoke-me@example.test");
  await shareCard.getByRole("button", { name: "🔗 Create link" }).click();

  const linkRow = shareCard.locator("li", { hasText: "Revoke Me" });
  const shareUrlText = await linkRow.locator(".truncate.text-xs.text-gray-500").innerText();
  const token = shareUrlText.split("/share/")[1];

  await linkRow.getByRole("button", { name: "Revoke" }).click();
  await expect(shareCard.getByText("Revoked")).toBeVisible();

  const visitorContext = await browser.newContext();
  const visitorPage = await visitorContext.newPage();
  await visitorPage.goto(`/share/${token}`);
  await expect(visitorPage.getByText("Link not available")).toBeVisible();
  await visitorContext.close();
});
