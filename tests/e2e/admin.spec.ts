import { expect, test } from "@playwright/test";
import { USERS, login, prepare } from "./helpers";

test.beforeEach(async ({ context, baseURL }) => { await prepare(context, baseURL!); });

test("admin orders list pages past the first 100", async ({ page }) => {
  await login(page, USERS.admin, "/admin/orders");
  await expect(page.getByText("100 lignes")).toBeVisible();
  await page.getByRole("button", { name: "Afficher les 100 suivants" }).click();
  // the demo shops' orders + 150 fixtures: a second full page arrives, without duplicates
  await expect(page.getByText("200 lignes")).toBeVisible();
});

test("admin sees recorded errors and can resolve them", async ({ page }) => {
  await login(page, USERS.admin, "/admin/errors");
  await expect(page.getByText("TypeError: e2e sample error")).toBeVisible();
  await page.getByRole("button", { name: "Marquer résolue" }).first().click();
  await expect(page.getByText("Erreur marquée résolue")).toBeVisible();
  await expect(page.getByText("TypeError: e2e sample error")).toHaveCount(0);
});

test("non-admins cannot use the admin console", async ({ page }) => {
  await login(page, USERS.buyer, "/admin");
  await expect(page.getByText("TypeError: e2e sample error")).toHaveCount(0);
  await page.goto("/admin/errors");
  await expect(page.getByText("TypeError: e2e sample error")).toHaveCount(0);
});
