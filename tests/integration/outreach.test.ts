import { it, expect, vi } from "vitest";
import { perform } from "@/app/dashboard/actions";
const { send, insert, upsert, id } = vi.hoisted(() => ({
  send: vi.fn(),
  insert: vi.fn(() => ({ throwOnError: async () => ({}) })),
  upsert: vi.fn(() => ({ throwOnError: async () => ({}) })),
  id: "13579246-1000-4000-8000-123456789012",
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail: send }) },
}));
vi.mock("@/modules/outreach/workspace", () => ({
  workspace: async () => ({
    people: [
      {
        id,
        key: "founder_id",
        facts: { company: "Sample" },
        reasons: ["skills · ai"],
      },
    ],
    profile: { skills: ["AI"] },
    owner: true,
    user_id: "owner",
    db: { from: () => ({ insert, upsert }) },
  }),
}));
vi.mock("@/lib/ai/client", () => ({
  createAIClient: () => ({
    model: "mock",
    client: {
      chat: {
        completions: {
          create: async () => ({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    subject: "AI role",
                    body: "Can we talk?",
                    explanation: "AI skill",
                  }),
                },
              },
            ],
          }),
        },
      },
    },
  }),
}));
it("generates, edits, saves and logs only an allowed test", async () => {
  const recipient = "me@example.org";
  for (const [key, value] of Object.entries({
    TEST_EMAIL_RECIPIENT: recipient,
    SMTP_FROM: recipient,
    SMTP_HOST: "smtp.example.org",
    SMTP_PORT: "587",
    SMTP_USER: "sample",
    SMTP_PASSWORD: "fixture",
  }))
    vi.stubEnv(key, value);
  try {
    const generated = await perform({
      id,
      action: "Generate",
      reason: "internship",
    });
    expect(generated.result?.subject).toBe("AI role");
    const draft = { id, subject: "Edited", body: "Edited text" };
    await perform({ ...draft, action: "Save" });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ body: draft.body, founder_id: id }),
      expect.anything(),
    );
    await perform({
      ...draft,
      action: "Test",
      recipient: "external@example.org",
    });
    expect(send).not.toHaveBeenCalled();
    await perform({ ...draft, action: "Test", recipient });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        envelope: { from: recipient, to: [recipient] },
        text: draft.body,
      }),
    );
    expect(insert).toHaveBeenCalledTimes(3);
    expect(insert).toHaveBeenLastCalledWith(
      expect.objectContaining({ event_type: "Test sent" }),
    );
  } finally {
    vi.unstubAllEnvs();
  }
});
