import { requireProfileUser } from "@/lib/supabase/profile-session";
import { enabled, getOrigin, getCallback, getOptions, scopes, seal } from "@/lib/gmail";
import { NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";

export async function GET() {
  // Read at request time — getCallback() returns the correct production URL.
  const callback = getCallback();
  const origin = getOrigin();

  if (!enabled)
    return NextResponse.redirect(origin + "/dashboard?view=Drafts&gmail=setup");

  const user = await requireProfileUser().catch(() => null);
  if (!user) return NextResponse.redirect(origin + "/account");

  const state = randomBytes(32).toString("base64url"),
    verifier = randomBytes(48).toString("base64url");

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: callback,
    response_type: "code",
    scope: scopes.join(" "),
    access_type: "offline",
    prompt: "consent select_account",
    state,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });

  console.log("[gmail/connect] redirect_uri:", callback);

  const response = NextResponse.redirect(
    "https://accounts.google.com/o/oauth2/v2/auth?" + params,
  );
  response.cookies.set(
    "gmail_state",
    seal({ state, verifier }, "state:" + user),
    { ...getOptions(), maxAge: 600 },
  );
  return response;
}
