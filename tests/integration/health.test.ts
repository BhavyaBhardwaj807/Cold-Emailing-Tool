import { expect, it, vi, afterEach } from "vitest";
import { GET } from "@/app/api/health/route";
afterEach(() => {
  vi.unstubAllGlobals();
});
it("reports application health without fetching external data", async () => {
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
  const response = await GET();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    status: "ok",
    app: "startup-outreach",
  });
  expect(fetchSpy).not.toHaveBeenCalled();
});
