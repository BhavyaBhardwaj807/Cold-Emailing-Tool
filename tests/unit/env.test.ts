import { expect, it, vi } from "vitest";
import { readEnv } from "@/lib/env";
vi.mock("server-only", () => ({}));
it("defaults locally without integrations", () => {
  expect(readEnv({}).APP_URL).toBe("http://localhost:3000");
});
it("accepts blank credentials", () => {
  const blank = Object.fromEntries(
    [
      "SUPABASE_URL",
      "SUPABASE_ANON_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
      "AICREDITS_API_KEY",
      "AICREDITS_BASE_URL",
      "AICREDITS_MODEL",
      "SMTP_HOST",
      "SMTP_PORT",
      "SMTP_USER",
      "SMTP_PASSWORD",
      "SMTP_FROM",
    ].map((key) => [key, ""]),
  );
  const { APP_URL, ...rest } = readEnv({
    ...blank,
    APP_URL: "https://example.org",
  });
  expect(APP_URL).toBe("https://example.org");
  expect(Object.values(rest).every((value) => value === undefined)).toBe(true);
});
it("parses a port", () =>
  expect(readEnv({ SMTP_PORT: "587" }).SMTP_PORT).toBe(587));
it.each(["0", "65536", "1.5", "abc"])("rejects port %s", (SMTP_PORT) => {
  expect(() => readEnv({ SMTP_PORT })).toThrow(/SMTP_PORT/);
});
it.each(["APP_URL", "SUPABASE_URL"])("redacts invalid %s errors", (key) => {
  const parse = () => readEnv({ [key]: "sensitive", SMTP_PASSWORD: "private" });
  expect(parse).toThrow(new RegExp(key));
  expect(parse).toThrow(/^\w+ must be an HTTP\(S\) URL$/);
});
