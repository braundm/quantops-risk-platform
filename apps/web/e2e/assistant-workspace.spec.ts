import { expect, test } from "@playwright/test";

test("the dock is available after login, and the lab belongs to a non-demo profile", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Asystent", exact: true })).toHaveCount(0);
  await page.getByLabel("Login", { exact: true }).fill("admin");
  await page.getByLabel(/hasło/i, { exact: true }).fill("admin");
  await page.getByRole("button", { name: /otwórz mój portfel/i }).click();
  await page.getByRole("button", { name: "Asystent", exact: true }).click();
  const dock = page.getByRole("dialog");
  await expect(dock).toBeVisible();
  await dock.getByLabel("Twoje pytanie").fill("Jaka jest największa pozycja?");
  await dock.getByRole("button", { name: "Zapytaj" }).click();
  await expect(dock.getByRole("log")).toContainText("LAB-SYN-01");
  await dock.getByRole("button", { name: "Zamknij asystenta" }).click();
  await expect(page.getByRole("button", { name: "Laboratorium asystenta" })).toHaveCount(0);
  await page.getByRole("button", { name: "Wyloguj się", exact: true }).click();
  await expect(page.getByRole("button", { name: "Asystent", exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Załóż konto" }).click();
  await page.getByLabel("Nazwa wyświetlana").fill("Synthetic lab owner");
  await page.getByLabel("Login", { exact: true }).fill("synthetic.lab-owner");
  await page.getByLabel("Hasło", { exact: true }).fill("Synthetic-browser-test-passphrase!");
  await page.getByLabel("Powtórz hasło").fill("Synthetic-browser-test-passphrase!");
  await page.getByRole("button", { name: /utwórz konto i kontynuuj/i }).click();
  await page.getByRole("button", { name: "Laboratorium asystenta" }).click();
  await expect(page.getByRole("heading", { name: "Laboratorium asystenta" })).toBeVisible();
  await page.getByRole("button", { name: "Uruchom porównanie" }).click();
  await expect(page.getByRole("region", { name: "Wyniki porównania" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Asystent", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
