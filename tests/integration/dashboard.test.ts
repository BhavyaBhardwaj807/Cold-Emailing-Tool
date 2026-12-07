import { it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Page from "@/app/dashboard/page";
vi.mock("@/app/dashboard/actions", () => ({
  perform: vi.fn(),
  saveResearch: vi.fn(),
}));
vi.mock("@/modules/outreach/workspace", () => ({
  PEOPLE_PAGE_SIZE: 25,
  workspace: async () => {
    const events = [
      {
        id: "event",
        founder_id: "a",
        event_type: "Reviewed",
        created_at: "2026-01-01T12:00:00Z",
      },
    ];
    const people = ["a", "b"].map((id) => ({
      id,
      key: "founder_id",
      row: { name: "Founder " + id, role: "CEO" },
      facts: { name: "Founder " + id, company: "Example Co" },
      company: {
        id: "co",
        name: "Example Co",
        industry: "Software",
        stage: "Seed",
        description: "Example product",
        website: "https://example.com",
      },
      emails: [],
      history: id === "a" ? events : [],
      score: 2,
      reasons: ["Shared skill"],
      draft:
        id === "a"
          ? { subject: "Introduction", body: "Hello there" }
          : undefined,
    }));
    return { people, profile: {}, contacts: [], events };
  },
}));
async function render(query: Record<string, string>) {
  return renderToStaticMarkup(
    await Page({ searchParams: Promise.resolve(query) }),
  );
}
it("renders owner views, groups cofounders and filters stages", async () => {
  expect(await render({})).toContain("Relevant founders");
  expect(await render({ view: "People", search: "Founder b" })).not.toContain(
    "Founder a",
  );
  const directory = await render({ view: "Startups" });
  expect(directory.match(/Example product/g)).toHaveLength(1);
  expect(directory).toContain("Founder b");
  expect(await render({ view: "Drafts" })).toContain("Introduction");
  const detail = await render({ view: "Drafts", id: "a" });
  for (const label of [
    "Email verification",
    "Hello there",
    "Save draft",
    "Preview",
    "Shared skill",
  ])
    expect(detail).toContain(label);
  const tracker = await render({ view: "Tracker", progress: "Reviewed" });
  expect(tracker).toContain("Founder a");
  expect(tracker).not.toContain("Founder b");
});
vi.mock("server-only", () => ({}));
