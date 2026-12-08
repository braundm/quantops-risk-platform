import { expect, test } from "@playwright/test";

test("risk assistant answers and cites the synthetic portfolio without an OpenAI key", async ({ page }) => {
  await page.goto("/evidence");
  const assistant = page.getByRole("region", { name: "Tangwesta risk assistant" });
  await assistant.getByRole("button", { name: "Use an example" }).click();
  await assistant.getByRole("button", { name: "Ask assistant" }).click();
  const answer = assistant.getByRole("article", { name: "Assistant answer" });
  await expect(answer.getByText("Deterministic demo")).toBeVisible();
  await expect(answer.getByRole("link", { name: "Evidence 1", exact: true }).first()).toBeVisible();
  await expect(answer.getByRole("list", { name: "Sources" })).toContainText("synthetic");

  await assistant.getByLabel("Your question").fill("Should I buy a stock?");
  await assistant.getByRole("button", { name: "Ask assistant" }).click();
  await expect(answer.last().getByText("Scope check")).toBeVisible();
  await expect(answer).toHaveCount(2);
});
