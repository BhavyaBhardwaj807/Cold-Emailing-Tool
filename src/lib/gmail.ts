import "server-only";
import { cookies } from "next/headers";
import {
  createHash,
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Origin and callback — read at REQUEST TIME, not module initialisation time.
//
// Why this matters on Vercel (and any serverless host):
//   Next.js evaluates module-level expressions once during the build or at
//   cold-start bundling. At that point process.env.APP_URL is undefined, so
//   `process.env.APP_URL || "http://localhost:3000"` captures the fallback
//   permanently, even though APP_URL is set correctly in the Vercel dashboard.
//
//   Moving the read inside a function defers it to the actual request, by which
//   time the runtime has injected all environment variables. The function is
//   cheap (one URL parse) and called only on the OAuth connect/callback paths.
// ---------------------------------------------------------------------------

/** Application origin, read at request time from APP_URL. */
export function getOrigin(): string {
  return new URL(process.env.APP_URL || "http://localhost:3000").origin;
}

/**
 * The redirect URI sent to Google during OAuth and used in the token exchange.
 * Both calls must use the same value; this function guarantees that by deriving
 * both from the same APP_URL read.
 */
export function getCallback(): string {
  return getOrigin() + "/api/gmail/callback";
}

/** Cookie options, evaluated at request time so `secure` matches the actual origin. */
export function getOptions() {
  return {
    httpOnly: true,
    secure: getOrigin().startsWith("https:"),
    sameSite: "lax" as const,
    path: "/",
  };
}

export const enabled = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
);

export const scopes = ["gmail.compose", "gmail.metadata"].map(
  (s) => "https://www.googleapis.com/auth/" + s,
);

function key() {
  if (!enabled) throw Error("Missing OAuth settings");
  return createHash("sha256")
    .update("outreach Gmail v1:" + process.env.GOOGLE_CLIENT_SECRET)
    .digest();
}

export function seal(value: object, context: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([
    cipher.update(JSON.stringify(value)),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

export function open(value: string, context: string): unknown {
  const bytes = Buffer.from(value, "base64url");
  const cipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([
      cipher.update(bytes.subarray(28)),
      cipher.final(),
    ]).toString(),
  );
}

const connectionSchema = z.object({
  email: z.email(),
  refresh: z.string().min(1),
});

const connectionFullSchema = connectionSchema.extend({
  access: z.string().optional(),
  /** Unix ms when the access token expires */
  exp: z.number().optional(),
});

export type GmailConnection = z.infer<typeof connectionFullSchema>;

export async function connection(user: string): Promise<GmailConnection | null> {
  const value = (await cookies()).get("gmail_connection")?.value;
  if (!value || !enabled) return null;
  try {
    return connectionFullSchema.parse(open(value, "account:" + user));
  } catch {
    return null;
  }
}

/** Write an updated connection back to the cookie. */
export async function saveConnection(
  user: string,
  conn: GmailConnection,
): Promise<void> {
  (await cookies()).set(
    "gmail_connection",
    seal(conn, "account:" + user),
    { ...getOptions(), maxAge: 60 * 60 * 24 * 30 },
  );
}

export async function exchange(fields: Record<string, string>) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      ...fields,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error("Reconnect Gmail");
  return z
    .object({
      access_token: z.string(),
      refresh_token: z.string().optional(),
      expires_in: z.number().optional(),
      scope: z.string().optional(),
    })
    .parse(await response.json());
}

export class GmailError extends Error {
  constructor(public status: number) {
    super("Gmail request failed");
  }
}

export async function gmail(
  token: string,
  path: string,
  body?: object,
  method = body ? "POST" : "GET",
) {
  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/" + path,
    {
      method,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    },
  );
  if (!res.ok) throw new GmailError(res.status);
  return res.json();
}

/**
 * Per-process single-flight map for refresh operations.
 * Keyed by user_id; value is an in-flight Promise<string>.
 */
const inflight = new Map<string, Promise<string>>();

const TOKEN_BUFFER_MS = 60_000;

export async function accessToken(
  conn: GmailConnection,
  user: string,
  save: (c: GmailConnection) => Promise<void> = (c) => saveConnection(user, c),
): Promise<string> {
  if (conn.access && conn.exp && conn.exp - Date.now() > TOKEN_BUFFER_MS) {
    return conn.access;
  }

  const existing = inflight.get(user);
  if (existing) return existing;

  const refreshPromise = (async () => {
    try {
      const token = await exchange({
        grant_type: "refresh_token",
        refresh_token: conn.refresh,
      });
      const exp = Date.now() + (token.expires_in ?? 3600) * 1000;
      const updated: GmailConnection = {
        email: conn.email,
        refresh: token.refresh_token ?? conn.refresh,
        access: token.access_token,
        exp,
      };
      await save(updated);
      return token.access_token;
    } finally {
      inflight.delete(user);
    }
  })();

  inflight.set(user, refreshPromise);
  return refreshPromise;
}
