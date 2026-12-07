import { expect, it } from "vitest";
import { match, testAddress } from "../../src/modules/outreach/match";
it("ranks only supported overlaps", () => {
  const profile = {
    fullName: "Gold",
    skills: ["AI", "Python"],
    education: [{ field: "Banking" }],
  };
  expect(match(profile, "AI voice AI")).toEqual({
    score: 5,
    reasons: ["skills +5 · ai"],
  });
  expect(match(profile, "Banking").score).toBe(2);
  expect(match(profile, "Gold").score).toBe(0);
});
it("rejects missing, redirected and multiple recipients", () => {
  const own = "owner@example.org";
  expect(testAddress(own, own)).toBe(own);
  for (const bad of [
    undefined,
    "other@example.org",
    own + ",other@example.org",
    own + "\r\nBcc: x@example.org",
  ]) {
    expect(() => testAddress(bad, own)).toThrow();
    expect(() =>
      testAddress(
        bad,
        bad === own
          ? undefined
          : bad?.includes("@") && bad.startsWith("other")
            ? own
            : bad,
      ),
    ).toThrow();
  }
});
