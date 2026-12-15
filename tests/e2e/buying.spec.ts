import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { RUG, SHOP, SOLD, USERS, login, prepare } from "./helpers";

// first order: the address form; later orders: the saved address is pre-selected
async function fillAddressIfAsked(page: Page) {
  const commune = page.getByLabel("Commune");
  if (await commune.isVisible()) await commune.fill("Hydra");
}

test.beforeEach(async ({ context, baseURL }) => { await prepare(context, baseURL!); });

test("sold-out pieces cannot be ordered", async ({ page }) => {
  await login(page, USERS.buyer);
  await page.goto(SOLD);
  await expect(page.getByText("Épuisé").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Commander/ })).toHaveCount(0);
});

test("a buyer orders, then cancels before the shop confirms", async ({ page }) => {
  await login(page, USERS.buyer);
  await page.goto(SHOP);
  const card = page.locator("section > div").filter({ hasText: "Makrout au miel" });
  await card.getByRole("button", { name: /Ajouter/ }).click();
  await fillAddressIfAsked(page);
  await page.getByRole("button", { name: /Confirmer la commande/ }).click();
  await expect(page.getByRole("heading", { name: "Commande envoyée !" })).toBeVisible();

  await page.goto("/orders");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Annuler la commande" }).first().click();
  await expect(page.getByText("Commande annulée").first()).toBeVisible();
});

test("the last piece: once ordered it shows as sold out", async ({ page }) => {
  await login(page, USERS.buyer);
  await page.goto(SHOP);
  const card = page.locator("section > div").filter({ hasText: "Tapis kabyle unique" });
  await card.getByRole("button", { name: /Ajouter/ }).click();
  // only one piece: the + button is disabled
  await expect(card.getByRole("button", { name: "+" })).toBeDisabled();
  await fillAddressIfAsked(page);
  await page.getByRole("button", { name: /Confirmer la commande/ }).click();
  await expect(page.getByRole("heading", { name: "Commande envoyée !" })).toBeVisible();
  await page.goto(RUG);
  await expect(page.getByText("Épuisé").filter({ visible: true }).first()).toBeVisible();
});
