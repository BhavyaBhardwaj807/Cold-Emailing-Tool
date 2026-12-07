import { test, expect } from "@playwright/test";
test("serves the scaffold and health endpoint", async ({ page, request }) => {
  expect((await page.goto("/"))?.status()).toBe(200);
  await expect(
    page.getByRole("heading", { name: /Find founders/ }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Discover founders, build your profile and manage contacts.",
    ),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText(
    /supabase|gemini|smtp|connected/i,
  );
  await expect(page.getByRole("main")).toHaveCSS("display", "grid");
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({
    status: "ok",
    app: "startup-outreach",
  });
});
