import { it, expect, vi } from "vitest";
import { POST } from "@/app/api/profile/session/route";
const { signUp, signInWithPassword } = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
}));
vi.mock("@/lib/supabase/profile-session", () => ({
  createProfileSessionClient: async () => ({
    auth: { signUp, signInWithPassword },
  }),
}));
const credentials = { email: "person@example.com", password: "valid-password" };
function submit(data: object) {
  return POST(
    new Request("http://localhost/api/profile/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  );
}
it("distinguishes registration pending confirmation from active sessions", async () => {
  for (const session of [null, { user: { id: "test" } }]) {
    signUp.mockResolvedValueOnce({ data: { session }, error: null });
    expect(
      await (await submit({ ...credentials, signup: true })).json(),
    ).toEqual({ signedIn: !!session });
    expect(signUp).toHaveBeenCalledWith(credentials);
  }
  expect(signInWithPassword).not.toHaveBeenCalled();
});
it("keeps email login separate from registration", async () => {
  signInWithPassword.mockResolvedValueOnce({ error: null });
  expect(await (await submit(credentials)).json()).toEqual({ signedIn: true });
  expect(signInWithPassword).toHaveBeenCalledWith(credentials);
});
