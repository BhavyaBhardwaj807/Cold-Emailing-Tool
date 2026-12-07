import "server-only";
import { cookies } from "next/headers";
import {
  createHash,
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { z } from "zod";

export const origin = new URL(process.env.APP_URL || "http://localhost:3000")
  .origin;
export const callback = origin + "/api/gmail/callback";
export const enabled = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
);
export const options = {
  httpOnly: true,
  secure: origin.startsWith("https:"),
  sameSite: "lax" as const,
  path: "/",
};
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

/** Full connection including optional cached access token */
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

/** Write an updated connection back to the cookie (preserves existing maxAge). */
export async function saveConnection(
  user: string,
  conn: GmailConnection,
): Promise<void> {
  (await cookies()).set(
    "gmail_connection",
    seal(conn, "account:" + user),
    { ...options, maxAge: 60 * 60 * 24 * 30 },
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
      /** Lifetime in seconds reported by Google (usually 3600) */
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
 * Prevents two concurrent server actions for the same user from both
 * calling exchange() simultaneously.
 */
const inflight = new Map<string, Promise<string>>();

/**
 * Returns a valid access token for the given connection.
 * Reuses the cached token if it expires more than TOKEN_BUFFER_MS from now.
 * Falls back to exchange() otherwise, persisting the new token to the cookie.
 *
 * @param conn   Current connection (from `connection(user_id)`)
 * @param user   user_id string (used as cookie context and inflight key)
 * @param save   Callback to persist an updated connection; defaults to saveConnection
 */
const TOKEN_BUFFER_MS = 60_000; // refresh if less than 60 s remain

export async function accessToken(
  conn: GmailConnection,
  user: string,
  save: (c: GmailConnection) => Promise<void> = (c) => saveConnection(user, c),
): Promise<string> {
  // Return cached token when it has enough life left
  if (conn.access && conn.exp && conn.exp - Date.now() > TOKEN_BUFFER_MS) {
    return conn.access;
  }

  // Single-flight: if another concurrent call is already refreshing for this
  // user, wait for it and then re-read the cookie rather than issuing a second
  // exchange request.
  const existing = inflight.get(user);
  if (existing) {
    return existing;
  }

  const refreshPromise = (async () => {
    try {
      const token = await exchange({
        grant_type: "refresh_token",
        refresh_token: conn.refresh,
      });
      // expires_in is seconds; default to 3600 if absent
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
