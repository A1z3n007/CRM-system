import path from "path";
import { test, expect } from "@playwright/test";

test("показывает предупреждение при неверном шаблоне", async ({ page }) => {
  await page.goto("/data/import");
  await page.selectOption('select[name="dataset"]', "deals");

  const filePath = path.resolve(__dirname, "fixtures", "invalid.csv");
  await page.setInputFiles('input[type="file"]', filePath);

  await expect(page.getByText(/не соответствует шаблону/i)).toBeVisible();
});

