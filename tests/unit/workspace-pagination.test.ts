/**
 * Unit tests for workspace pagination (Fix #3) and cache tag invalidation (Fix #4).
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("server-only", () => ({}));

// ---- Pagination slice logic -------------------------------------------------

describe("people list pagination", () => {
  /** Replicates the slicing logic from page.tsx */
  function paginate<T>(list: T[], page: number, pageSize: number) {
    const offset = (page - 1) * pageSize;
    const pagedList = list.slice(offset, offset + pageSize);
    const totalPages = Math.ceil(list.length / pageSize);
    return { pagedList, totalPages, offset };
  }

  it("returns the first 25 items on page 1 by default", () => {
    const all = Array.from({ length: 60 }, (_, i) => i);
    const { pagedList, totalPages } = paginate(all, 1, 25);
    expect(pagedList).toHaveLength(25);
    expect(pagedList[0]).toBe(0);
    expect(pagedList[24]).toBe(24);
    expect(totalPages).toBe(3);
  });

  it("returns the correct slice for page 2", () => {
    const all = Array.from({ length: 60 }, (_, i) => i);
    const { pagedList } = paginate(all, 2, 25);
    expect(pagedList).toHaveLength(25);
    expect(pagedList[0]).toBe(25);
  });

  it("returns a partial last page without duplicates", () => {
    const all = Array.from({ length: 30 }, (_, i) => i);
    const { pagedList, totalPages } = paginate(all, 2, 25);
    expect(pagedList).toHaveLength(5);
    expect(pagedList[0]).toBe(25);
    expect(totalPages).toBe(2);
  });

  it("returns an empty slice beyond the last page (no duplicate or missing records)", () => {
    const all = Array.from({ length: 10 }, (_, i) => i);
    const { pagedList } = paginate(all, 3, 25);
    expect(pagedList).toHaveLength(0);
  });

  it("supports 50 per page", () => {
    const all = Array.from({ length: 100 }, (_, i) => i);
    const { pagedList, totalPages } = paginate(all, 1, 50);
    expect(pagedList).toHaveLength(50);
    expect(totalPages).toBe(2);
  });

  it("produces no duplicate items across pages", () => {
    const all = Array.from({ length: 75 }, (_, i) => i);
    const p1 = paginate(all, 1, 25).pagedList;
    const p2 = paginate(all, 2, 25).pagedList;
    const p3 = paginate(all, 3, 25).pagedList;
    const combined = [...p1, ...p2, ...p3];
    const unique = new Set(combined);
    expect(unique.size).toBe(combined.length);
    expect(combined).toHaveLength(75);
  });

  it("produces no missing items when all pages are combined", () => {
    const all = Array.from({ length: 75 }, (_, i) => i);
    const { totalPages } = paginate(all, 1, 25);
    const combined: number[] = [];
    for (let p = 1; p <= totalPages; p++) {
      combined.push(...paginate(all, p, 25).pagedList);
    }
    expect(combined.sort((a, b) => a - b)).toEqual(all);
  });
});

// ---- Cache tag invalidation -------------------------------------------------

describe("cache tag invalidation", () => {
  it("saveResearch calls revalidateTag for both startups and founders tags", async () => {
    const revalidateTag = vi.fn();
    const revalidatePath = vi.fn();
    vi.doMock("next/cache", () => ({ revalidateTag, revalidatePath }));
    vi.doMock("@/modules/outreach/workspace", () => ({
      workspace: async () => ({
        db: {
          rpc: vi.fn(() => ({ throwOnError: async () => ({}) })),
        },
        owner: true,
      }),
      STARTUPS_CACHE_TAG: "startups",
      FOUNDERS_CACHE_TAG: "founders",
    }));

    // Dynamically import after mocking
    const { saveResearch } = await import("@/app/dashboard/actions");

    const form = new FormData();
    form.set("startup", "");
    form.set("founder", "");
    form.set("company", "Acme Corp");
    form.set("website", "https://acme.example.com");
    form.set("description", "Makes everything");
    form.set("industry", "Hardware");
    form.set("stage", "Series A");
    form.set("source", "https://acme.example.com/source");
    form.set("name", "Jane Doe");
    form.set("role", "CEO");
    form.set("evidence", "https://acme.example.com/evidence");
    form.set("background", "");
    form.set("linkedin", "");
    form.set("email", "");
    form.set("citation", "");

    await saveResearch("", form);

    expect(revalidateTag).toHaveBeenCalledWith("startups", { expire: 0 });
    expect(revalidateTag).toHaveBeenCalledWith("founders", { expire: 0 });

    vi.resetModules();
  });

  it("STARTUPS_CACHE_TAG and FOUNDERS_CACHE_TAG are exported string constants", async () => {
    vi.resetModules();
    vi.doMock("next/cache", () => ({
      unstable_cache: (fn: unknown) => fn,
      revalidateTag: vi.fn(),
      revalidatePath: vi.fn(),
    }));
    vi.doMock("@/lib/supabase/server", () => ({
      createSupabaseServerClient: vi.fn(),
    }));
    vi.doMock("@/lib/gmail", () => ({ enabled: false, connection: vi.fn() }));
    vi.doMock("@/lib/supabase/profile-session", () => ({
      requireProfileUser: vi.fn(),
    }));
    vi.doMock("@/modules/profile/profile-service", () => ({
      getProfile: vi.fn(),
    }));
    vi.doMock("@/modules/outreach/match", () => ({
      prepareMatch: vi.fn(() => () => ({ score: 0, reasons: [] })),
    }));

    const { STARTUPS_CACHE_TAG, FOUNDERS_CACHE_TAG } = await import(
      "@/modules/outreach/workspace"
    );
    expect(typeof STARTUPS_CACHE_TAG).toBe("string");
    expect(typeof FOUNDERS_CACHE_TAG).toBe("string");
    expect(STARTUPS_CACHE_TAG).not.toBe(FOUNDERS_CACHE_TAG);

    vi.resetModules();
  });
});
