import "server-only";
import { z } from "zod";
const optional = z.string().optional();
const schema = z.object({
  APP_URL: z.httpUrl().default("http://localhost:3000"),
  SUPABASE_URL: z.httpUrl().optional(),
  SUPABASE_ANON_KEY: optional,
  SUPABASE_SECRET_KEY: optional,
  SUPABASE_SERVICE_ROLE_KEY: optional,
  AICREDITS_API_KEY: optional,
  AICREDITS_BASE_URL: z.httpUrl().optional(),
  AICREDITS_MODEL: optional,
  SMTP_HOST: optional,
  SMTP_PORT: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.int().min(1).max(65535))
    .optional(),
  SMTP_USER: optional,
  SMTP_PASSWORD: optional,
  SMTP_FROM: optional,
});
export function readEnv(
  source: Record<string, string | undefined> = process.env,
) {
  const values = Object.fromEntries(
    Object.keys(schema.shape).map((key) => [
      key,
      source[key]?.trim() ? source[key] : undefined,
    ]),
  );
  const result = schema.safeParse(values);
  if (!result.success) {
    throw new Error(
      result.error.issues
        .map(
          ({ path }) =>
            String(path[0]) +
            " must be " +
            (path[0] === "SMTP_PORT"
              ? "an integer from 1 to 65535"
              : "an HTTP(S) URL"),
        )
        .join(", "),
    );
  }
  return result.data;
}
