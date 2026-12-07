const tokens = (s: string) =>
  new Set(
    (s.toLowerCase().match(/[a-z][a-z0-9+#]*/g) ?? []).filter(
      (t) =>
        (t.length > 2 || ["ai", "ml", "ux", "ui"].includes(t)) &&
        !"the and for with from into using work software company founder india indian business team development built building tools"
          .split(" ")
          .includes(t),
    ),
  );
export function match(profile: Record<string, unknown>, description: string) {
  return prepareMatch(profile)(description);
}
export function prepareMatch(profile: Record<string, unknown>) {
  const fields = Object.entries(profile)
    .filter(([field]) => field !== "fullName")
    .map(
      ([field, value]) => [field, [...tokens(JSON.stringify(value))]] as const,
    );
  return (description: string) => {
    const target = tokens(description),
      reasons: string[] = [];
    let score = 0;
    for (const [field, keywords] of fields) {
      const words = keywords
        .filter(
          (w) =>
            target.has(w) &&
            ![
              "description",
              "role",
              "company",
              "field",
              "name",
              "technologies",
              "degree",
              "institution",
            ].includes(w),
        )
        .slice(0, 3);
      const points =
        words.length *
        (/skills|interest|goal/i.test(field)
          ? 5
          : field === "education"
            ? 2
            : 3);
      if (points) {
        score += points;
        reasons.push(field + " +" + points + " · " + words.join(", "));
      }
    }
    return { score, reasons };
  };
}
export function testAddress(
  requested: unknown,
  configured: string | undefined,
) {
  if (
    !configured ||
    requested !== configured ||
    !/^[-a-zA-Z0-9._+]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(configured)
  )
    throw Error("Only the configured test mailbox is allowed");
  return configured;
}
