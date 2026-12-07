import { test, expect } from "@playwright/test";
for (const width of [390, 1280])
  test("workspace navigation " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/dashboard");
    for (const title of [
      "My Profile",
      "Import Contacts",
      "Find Founders",
      "Startup Database",
      "Email Drafts",
      "Outreach Tracker",
      "Overview",
    ]) {
      if (width < 940)
        await page.getByRole("button", { name: "Toggle navigation" }).click();
      await page.locator("nav").getByText(title, { exact: true }).click();
      await expect(page.locator(".bar strong")).toHaveText(title);
      await expect(page.locator("main h1")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (title === "Import Contacts") {
        await page.route("**/api/imports", (route) => {
          const body = route.request().postData() || "";
          const counts = { total: 1, invalid: 0, duplicates: 0 };
          return route.fulfill({
            json: body.includes("preview")
              ? {
                  headers: ["Name", "Email"],
                  rows: [{ number: 2, cells: ["Example", "test@example.com"] }],
                  total: 1,
                  mapping: { name: 0, email: 1 },
                }
              : body.includes("validate")
                ? { ...counts, ready: 1, issues: [] }
                : { ...counts, imported: 1 },
          });
        });
        await page
          .getByLabel("Contact spreadsheet")
          .setInputFiles({
            name: "test.csv",
            mimeType: "text/csv",
            buffer: Buffer.from("Name,Email\nExample,test@example.com"),
          });
        await expect(page.getByText("Spreadsheet preview")).toBeVisible();
        for (const name of [
          "Validate contacts",
          "Edit mapping",
          "Validate contacts",
          "Import 1 contact",
          "Import another file",
        ])
          await page
            .getByRole("button", { name, exact: true })
            .click({ timeout: 4000 });
        await expect(page.getByText("Choose file")).toBeVisible();
      }
    }
  });
