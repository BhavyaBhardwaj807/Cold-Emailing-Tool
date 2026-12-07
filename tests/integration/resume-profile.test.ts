import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as parseResume } from "@/app/api/profile/parse/route";
import { GET, PUT } from "@/app/api/profile/route";
import { requireProfileUser } from "@/lib/supabase/profile-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ProfileError } from "@/modules/profile/http";
import { emptyProfile, MAX_PDF_BYTES } from "@/modules/profile/schema";
import { resumePdf } from "../resume-fixture";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/profile-session", () => ({
  requireProfileUser: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(),
}));

const userId = "00000000-0000-4000-8000-000000000001";
const resumeText = "Avery Example | Skills: TypeScript | 2024";
const requestUrl = "http://localhost/api/profile";
const profile = {
  ...emptyProfile,
  fullName: "Avery Example",
  skills: ["TypeScript"],
};

function upload(bytes: Uint8Array<ArrayBuffer>) {
  return parseResume(
    new Request(`${requestUrl}/parse`, {
      method: "POST",
      headers: { "Content-Type": "application/pdf" },
      body: bytes,
    }),
  );
}

function save(body: unknown) {
  return PUT(
    new Request(requestUrl, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

function mockAI(content: string, status = 200) {
  const fetch = vi.fn(async () =>
    Response.json(
      status === 200
        ? { choices: [{ finish_reason: "stop", message: { content } }] }
        : { error: { message: "Upstream failure" } },
      { status },
    ),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("resume profile routes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireProfileUser).mockResolvedValue(userId);
    vi.stubEnv("AICREDITS_API_KEY", "test-key");
    vi.stubEnv("AICREDITS_BASE_URL", "https://example.test/v1");
    vi.stubEnv("AICREDITS_MODEL", "example/chat");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("extracts real PDF text through the configured SDK and returns a grounded draft without persisting it", async () => {
    const provider = mockAI(
      JSON.stringify({
        ...profile,
        skills: ["TypeScript", "Python"],
        headline: "Senior engineer",
        interests: ["Climbing"],
        experience: [
          {
            company: "",
            role: "",
            startDate: "202",
            endDate: "",
            description: "",
          },
        ],
      }),
    );
    const response = await upload(resumePdf(resumeText));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({ profile, resumeText });
    expect(provider).toHaveBeenCalledWith(
      "https://example.test/v1/chat/completions",
      expect.objectContaining({
        body: expect.stringContaining('"model":"example/chat"'),
      }),
    );
    expect(createSupabaseServerClient).not.toHaveBeenCalled();
  });

  it("gives actionable errors for scanned, invalid and oversized PDFs without calling AICredits", async () => {
    const provider = mockAI(JSON.stringify(profile));
    const scan = await upload(resumePdf());
    expect(scan.status).toBe(422);
    expect((await scan.json()).error).toMatch(/no extractable text/);
    expect((await upload(new Uint8Array(15))).status).toBe(422);
    expect((await upload(new Uint8Array(MAX_PDF_BYTES + 1))).status).toBe(413);
    expect(provider).not.toHaveBeenCalled();
  });

  it.each(["invalid JSON", '{"skills":"TypeScript"}'])(
    "rejects an invalid AI response",
    async (output) => {
      mockAI(output);
      const response = await upload(resumePdf(resumeText));
      expect(response.status).toBe(502);
      expect((await response.json()).error).toMatch(/invalid profile/);
    },
  );

  it("handles provider errors without disclosing the upstream response", async () => {
    mockAI("", 429);
    const response = await upload(resumePdf(resumeText));
    expect(response.status).toBe(502);
    expect((await response.json()).error).toMatch(
      /AICredits could not process/,
    );
  });

  it("requires a verified user before sending PDF text or accessing the database", async () => {
    vi.mocked(requireProfileUser).mockRejectedValue(
      new ProfileError("Sign in.", 401),
    );
    const provider = mockAI(JSON.stringify(profile));
    expect((await GET()).status).toBe(401);
    expect((await save({ profile, resumeText })).status).toBe(401);
    expect((await upload(resumePdf(resumeText))).status).toBe(401);
    expect(provider).not.toHaveBeenCalled();
    expect(createSupabaseServerClient).not.toHaveBeenCalled();
  });

  it("saves the approved draft, retrieves it by owner, and retains resume text when editing a saved profile", async () => {
    const stored = { full_name: profile.fullName, extracted_profile: profile };
    const maybeSingle = vi
      .fn()
      .mockResolvedValueOnce({ data: { user_id: userId } })
      .mockResolvedValueOnce({ data: stored })
      .mockResolvedValueOnce({ data: { user_id: userId } });
    const select = vi.fn(() => ({ eq, maybeSingle }));
    const eq = vi.fn(() => ({ select, maybeSingle }));
    const upsert = vi.fn(() => ({ select }));
    const update = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ select, upsert, update }));
    vi.mocked(createSupabaseServerClient).mockReturnValue({
      from,
    } as unknown as ReturnType<typeof createSupabaseServerClient>);

    expect(
      (await save({ profile, resumeText, user_id: "someone-else" })).status,
    ).toBe(400);
    expect(from).not.toHaveBeenCalled();
    expect((await save({ profile, resumeText })).status).toBe(200);
    expect(upsert).toHaveBeenCalledWith(
      {
        user_id: userId,
        full_name: profile.fullName,
        extracted_profile: profile,
        resume_text: resumeText,
      },
      { onConflict: "user_id" },
    );
    expect(await (await GET()).json()).toEqual({ profile });
    expect(eq).toHaveBeenLastCalledWith("user_id", userId);
    const edited = { ...profile, headline: "Frontend developer" };
    expect((await save({ profile: edited })).status).toBe(200);
    expect(update).toHaveBeenCalledWith({
      full_name: profile.fullName,
      extracted_profile: edited,
    });
    expect(eq).toHaveBeenLastCalledWith("user_id", userId);
  });
});
