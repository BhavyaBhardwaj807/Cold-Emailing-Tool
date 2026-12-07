import { test, expect } from "@playwright/test";
import { emptyProfile, type Profile } from "../../src/modules/profile/schema";
import { resumePdf } from "../resume-fixture";

test("reviews and edits a resume draft before explicitly saving it", async ({
  page,
}) => {
  let signedIn = false;
  let saved: Profile | null = null;
  const uploaded = {
    ...emptyProfile,
    fullName: "Avery Example",
    skills: ["TypeScript"],
  };

  await page.route("**/api/profile/session", async (route) => {
    signedIn = true;
    await route.fulfill({ json: { signedIn } });
  });
  await page.route("**/api/profile", async (route) => {
    if (!signedIn) {
      await route.fulfill({ status: 401, json: { error: "Sign in." } });
      return;
    }
    if (route.request().method() === "PUT")
      saved = route.request().postDataJSON().profile;
    await route.fulfill({ json: { profile: saved } });
  });
  await page.route("**/api/profile/parse", async (route) => {
    expect(route.request().headers()["content-type"]).toBe("application/pdf");
    expect(route.request().postDataBuffer()?.subarray(0, 8).toString()).toBe(
      "%PDF-1.4",
    );
    await route.fulfill({
      json: { profile: uploaded, resumeText: "Avery Example | TypeScript" },
    });
  });

  await page.goto("/");
  await page.getByRole("link", { name: "Build your profile" }).click();
  await page.getByLabel("Email").fill("avery@example.com");
  await page.getByLabel("Password").fill("example-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Your profile is empty.")).toBeVisible();
  await page.getByLabel("Resume PDF").setInputFiles({
    name: "invalid.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("invalid"),
  });
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Choose a PDF resume.",
  );

  const bytes = Array.from(resumePdf("Avery Example | TypeScript"));
  const transfer = await page.evaluateHandle((payload) => {
    const data = new DataTransfer();
    data.items.add(
      new File([new Uint8Array(payload)], "resume.pdf", {
        type: "application/pdf",
      }),
    );
    return data;
  }, bytes);
  await page
    .getByText("Drag and drop your PDF here")
    .dispatchEvent("drop", { dataTransfer: transfer });
  await expect(page.getByText("Review your profile")).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveValue("Avery Example");
  expect(saved).toBeNull();

  await page.getByLabel("Headline").fill("Frontend developer");
  await page.getByRole("button", { name: "Remove skill 1" }).click();
  await page.getByRole("button", { name: "Add skill", exact: true }).click();
  await page.getByRole("textbox", { name: "Skill", exact: true }).fill("React");
  await page.getByRole("button", { name: "Add education" }).click();
  await page.getByLabel("Institution").fill("Example University");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("status")).toHaveText("Profile saved.");

  await expect(page.getByLabel("Headline")).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Your saved profile")).toBeVisible();
  await page.getByRole("button", { name: "Edit profile", exact: true }).click();
  await expect(page.getByLabel("Headline")).toHaveValue("Frontend developer");
  await expect(
    page.getByRole("textbox", { name: "Skill", exact: true }),
  ).toHaveValue("React");
  await expect(page.getByLabel("Institution")).toHaveValue(
    "Example University",
  );
});
