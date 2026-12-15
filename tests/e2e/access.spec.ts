import { expect, test } from "@playwright/test";
import { SHOP, USERS, login, prepare } from "./helpers";

test.beforeEach(async ({ context, baseURL }) => { await prepare(context, baseURL!); });

test("visitors only see the neutral invitation page", async ({ page }) => {
  await page.goto(SHOP);
  await expect(page).toHaveURL(/\/invite/);
  await expect(page.getByRole("heading", { name: "Accès privé" })).toBeVisible();
  // nothing about what Bledify sells
  await expect(page.locator("body")).not.toContainText(/fait main|artisan|tapis|makrout/i);
  await page.getByLabel("Code d'invitation").fill("ABCD-EFGH");
  await page.getByRole("button", { name: "Entrer" }).click();
  await expect(page.getByText("Code invalide, déjà utilisé ou expiré.")).toBeVisible();
});

test("a valid code opens sign-up only, and the new account joins", async ({ page }) => {
  await page.goto("/i/TEST-2345");
  await expect(page).toHaveURL(/\/signup/);
  await expect(page.getByText("Invitation valide")).toBeVisible();
  // the code alone does not open the marketplace
  await page.goto("/explore");
  await expect(page).toHaveURL(/\/invite/);
  // create the account
  await page.goto("/signup?invited=1");
  await page.getByLabel("Nom complet").fill("Nadia Nouvelle");
  await page.getByLabel("E-mail").fill(`new-${Date.now()}@e2e.test`);
  await page.getByLabel("Mot de passe").fill("e2e-password-123");
  await page.getByRole("button", { name: "Créer un compte" }).click();
  await expect(page).not.toHaveURL(/\/(signup|invite)/);
  await page.goto("/explore");
  await expect(page).toHaveURL(/\/explore/);
  await expect(page.getByText("Tapis kabyle unique").first()).toBeVisible();
});

test("an account without an invitation is sent back to the invitation page", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(USERS.outsider);
  await page.getByLabel("Mot de passe").fill("e2e-password");
  await page.getByRole("button", { name: "Se connecter" }).click();
  // the login lands on the invitation page (no access yet)…
  await expect(page).toHaveURL(/\/invite\?reason=no_access/);
  // …and so does any other page
  await page.goto("/explore");
  await expect(page).toHaveURL(/\/invite\?reason=no_access/);
  await expect(page.getByText("Ce compte n'a pas encore d'invitation.")).toBeVisible();
});

test("members get the branded 404 page", async ({ page }) => {
  await login(page, USERS.buyer);
  await page.goto("/cette-page-n-existe-pas");
  await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
});
