import { test, expect } from "@playwright/test";
for (const width of [375, 1440])
  test("public tour and signup " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/api/profile", (r) =>
      r.fulfill({ status: 401, json: { error: "Sign in" } }),
    );
    await page.route("**/api/profile/session", (r) => {
      expect(r.request().postDataJSON().signup).toBe(true);
      return r.fulfill({ json: { signedIn: false } });
    });
    await page.goto("/");
    await page.screenshot({ path: test.info().outputPath("homepage.png") });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    for (const name of ["Draft", "Tracker", "Founders"]) {
      const button = page.getByRole("button", { name, exact: true });
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
    }
    await page.getByRole("link", { name: "Sign up", exact: true }).click();
    await page.getByLabel("Email").fill("person@example.com");
    await page.getByLabel("Password").fill("long-password");
    await page.getByRole("button", { name: "Sign up", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Check your inbox");
    await expect(
      page.getByRole("button", { name: "Sign in", exact: true }),
    ).toBeVisible();
  });
