import { expect, type BrowserContext, type Page } from "@playwright/test";

export const USERS = {
  admin: "admin@e2e.test",
  seller: "seller@e2e.test",
  buyer: "buyer@e2e.test",
  outsider: "outsider@e2e.test",
} as const;
export const SHOP = "/s/atelier-e2e";
export const RUG = "/p/bbbbbbbb-0000-0000-0000-000000000001";
export const SOLD = "/p/bbbbbbbb-0000-0000-0000-000000000003";

/** French, wilaya chosen (no GPS prompt), first-visit location flow already done. */
export async function prepare(context: BrowserContext, baseURL: string, lang: "fr" | "ar" = "fr") {
  await context.addCookies([
    { name: "lang", value: lang, url: baseURL },
    { name: "loc", value: "16.manual", url: baseURL },
  ]);
  await context.addInitScript(() => { try { localStorage.setItem("geo_auto_v1", "1"); } catch { /* ignore */ } });
}

/** Signs in through the real login page (any password works on the test auth server). */
export async function login(page: Page, email: string, next = "/") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Mot de passe").fill("e2e-password");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
