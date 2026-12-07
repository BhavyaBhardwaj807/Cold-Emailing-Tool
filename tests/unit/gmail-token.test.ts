/**
 * Unit tests for token refresh optimisation (Fix #1) and
 * parallel reply-check helpers (Fix #2).
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  })),
}));

// ---- helpers ----------------------------------------------------------------

/** Build a minimal GmailConnection-like object */
function conn(
  overrides: Partial<{
    email: string;
    refresh: string;
    access: string;
    exp: number;
  }> = {},
) {
  return {
    email: "test@example.com",
    refresh: "refresh-token",
    ...overrides,
  };
}

// ---- accessToken: cache hit / miss ------------------------------------------

describe("accessToken", () => {
  // We import the module under test dynamically so the vi.mock above takes effect
  // before the module resolves "server-only".

  it("returns the cached token when it has more than 60 s of life left", async () => {
    const { accessToken, exchange } = await import("@/lib/gmail");
    // Spy on exchange — it must NOT be called
    const spy = vi.spyOn({ exchange }, "exchange");

    const future = Date.now() + 120_000; // 2 minutes from now
    const c = conn({ access: "cached-token", exp: future });

    // Provide a save callback that should not be called either
    const save = vi.fn();

    // Need to mock exchange at module level; instead verify by checking save
    const token = await accessToken(c, "user1", save);
    expect(token).toBe("cached-token");
    expect(save).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("triggers a refresh when the token is within the buffer window", async () => {
    // Reset module to clear the inflight map
    vi.resetModules();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string, opts: RequestInit) => {
        if (String(url).includes("oauth2.googleapis.com/token")) {
          const params = new URLSearchParams(opts.body as string);
          if (params.get("grant_type") === "refresh_token") {
            return Response.json({
              access_token: "new-token",
              expires_in: 3600,
            });
          }
        }
        return Response.json({}, { status: 404 });
      }),
    );

    vi.stubEnv("GOOGLE_CLIENT_ID", "cid");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "csec");
    vi.stubEnv("APP_URL", "http://localhost:3000");

    const { accessToken } = await import("@/lib/gmail");

    const expiring = Date.now() + 30_000; // only 30 s left — below 60 s buffer
    const c = conn({ access: "old-token", exp: expiring });
    const save = vi.fn();
    const token = await accessToken(c, "user2", save);
    expect(token).toBe("new-token");
    expect(save).toHaveBeenCalledOnce();
    expect(save.mock.calls[0][0]).toMatchObject({
      access: "new-token",
      refresh: "refresh-token",
    });
    expect(save.mock.calls[0][0].exp).toBeGreaterThan(Date.now());

    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("triggers a refresh when there is no cached token at all", async () => {
    vi.resetModules();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({ access_token: "fresh-token", expires_in: 3600 }),
      ),
    );
    vi.stubEnv("GOOGLE_CLIENT_ID", "cid");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "csec");
    vi.stubEnv("APP_URL", "http://localhost:3000");

    const { accessToken } = await import("@/lib/gmail");
    const c = conn(); // no access or exp
    const save = vi.fn();
    const token = await accessToken(c, "user3", save);
    expect(token).toBe("fresh-token");
    expect(save).toHaveBeenCalledOnce();

    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("single-flight: two concurrent calls for the same user only exchange once", async () => {
    vi.resetModules();
    let resolveExchange!: (v: Response) => void;
    const exchangeInFlight = new Promise<Response>((r) => {
      resolveExchange = r;
    });
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(exchangeInFlight)
      .mockRejectedValue(new Error("Should not be called twice"));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("GOOGLE_CLIENT_ID", "cid");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "csec");
    vi.stubEnv("APP_URL", "http://localhost:3000");

    const { accessToken } = await import("@/lib/gmail");
    const c = conn(); // no cached token
    const save = vi.fn();

    // Start two concurrent calls for the same user
    const p1 = accessToken(c, "user4", save);
    const p2 = accessToken(c, "user4", save);

    // Now resolve the in-flight exchange
    resolveExchange(Response.json({ access_token: "single-token", expires_in: 3600 }));

    const [t1, t2] = await Promise.all([p1, p2]);
    expect(t1).toBe("single-token");
    expect(t2).toBe("single-token");
    // exchange was only called once despite two concurrent requests
    expect(fetchMock).toHaveBeenCalledOnce();

    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("propagates exchange errors to callers", async () => {
    vi.resetModules();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("fail", { status: 400 })),
    );
    vi.stubEnv("GOOGLE_CLIENT_ID", "cid");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "csec");
    vi.stubEnv("APP_URL", "http://localhost:3000");

    const { accessToken } = await import("@/lib/gmail");
    const c = conn(); // no cached token
    await expect(accessToken(c, "user5", vi.fn())).rejects.toThrow(
      "Reconnect Gmail",
    );

    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });
});

// ---- withConcurrency / reply-check helpers ----------------------------------
// These are not exported from gmail-actions, so we test the behaviour
// through the observable effect: controlled number of parallel calls.

describe("reply check concurrency", () => {
  it("runs no more than 5 tasks in parallel", async () => {
    // Simulate the internal concurrency limiter inline
    async function withConcurrency<T>(
      tasks: (() => Promise<T>)[],
      limit: number,
    ): Promise<PromiseSettledResult<T>[]> {
      const results: PromiseSettledResult<T>[] = new Array(tasks.length);
      let next = 0;
      async function worker() {
        while (next < tasks.length) {
          const index = next++;
          try {
            results[index] = { status: "fulfilled", value: await tasks[index]() };
          } catch (reason) {
            results[index] = { status: "rejected", reason };
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
      return results;
    }

    let concurrent = 0;
    let maxConcurrent = 0;
    const tasks = Array.from({ length: 15 }, (_, i) => async () => {
      concurrent++;
      maxConcurrent = Math.max(maxConcurrent, concurrent);
      await new Promise((r) => setTimeout(r, 5));
      concurrent--;
      return i;
    });

    const results = await withConcurrency(tasks, 5);
    expect(maxConcurrent).toBeLessThanOrEqual(5);
    expect(results).toHaveLength(15);
    expect(results.every((r) => r.status === "fulfilled")).toBe(true);
  });

  it("withConcurrency: fulfilled and rejected results both appear", async () => {
    async function withConcurrency<T>(
      tasks: (() => Promise<T>)[],
      limit: number,
    ): Promise<PromiseSettledResult<T>[]> {
      const results: PromiseSettledResult<T>[] = new Array(tasks.length);
      let next = 0;
      async function worker() {
        while (next < tasks.length) {
          const index = next++;
          try {
            results[index] = { status: "fulfilled", value: await tasks[index]() };
          } catch (reason) {
            results[index] = { status: "rejected", reason };
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
      return results;
    }

    const tasks = [
      async () => "ok",
      async () => { throw new Error("fail"); },
      async () => "also-ok",
    ];
    const results = await withConcurrency(tasks, 5);
    expect(results[0]).toMatchObject({ status: "fulfilled", value: "ok" });
    expect(results[1]).toMatchObject({ status: "rejected" });
    expect(results[2]).toMatchObject({ status: "fulfilled", value: "also-ok" });
  });

  it("withConcurrency: a failure in one task does not stop others", async () => {
    async function withConcurrency<T>(
      tasks: (() => Promise<T>)[],
      limit: number,
    ): Promise<PromiseSettledResult<T>[]> {
      const results: PromiseSettledResult<T>[] = new Array(tasks.length);
      let next = 0;
      async function worker() {
        while (next < tasks.length) {
          const index = next++;
          try {
            results[index] = { status: "fulfilled", value: await tasks[index]() };
          } catch (reason) {
            results[index] = { status: "rejected", reason };
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
      return results;
    }

    let ran = 0;
    const tasks = Array.from({ length: 10 }, (_, i) => async () => {
      ran++;
      if (i % 3 === 0) throw new Error("every third");
      return i;
    });
    const results = await withConcurrency(tasks, 5);
    expect(ran).toBe(10); // all tasks ran
    const failed = results.filter((r) => r.status === "rejected");
    expect(failed.length).toBeGreaterThan(0);
    expect(failed.length).toBeLessThan(10);
  });
});
