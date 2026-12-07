import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireProfileUser } from "@/lib/supabase/profile-session";
import {
  getOrigin,
  getCallback,
  getOptions,
  open,
  seal,
  exchange,
  gmail,
  scopes,
} from "@/lib/gmail";

export async function GET(request: NextRequest) {
  // Read at request time — both getOrigin() and getCallback() use APP_URL.
  const origin = getOrigin();
  const callback = getCallback();

  console.log("[gmail/callback] redirect_uri:", callback);

  const params = request.nextUrl.searchParams;
  const result = (status: string) => {
    const response = NextResponse.redirect(
      origin + "/dashboard?view=Drafts&gmail=" + status,
    );
    response.cookies.delete("gmail_state");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  };
  try {
    const user = await requireProfileUser();
    const { state, verifier } = z
      .object({ state: z.string(), verifier: z.string() })
      .parse(
        open(request.cookies.get("gmail_state")?.value || "", "state:" + user),
      );
    if (state !== params.get("state") || !params.get("code"))
      return result("cancelled");
    const token = await exchange({
      code: params.get("code")!,
      grant_type: "authorization_code",
      code_verifier: verifier,
      redirect_uri: callback,
    });
    if (
      !token.refresh_token ||
      !scopes.every((s) => token.scope?.split(" ").includes(s))
    )
      return result("permissions");
    const email = z
      .email()
      .parse((await gmail(token.access_token, "profile")).emailAddress);
    const exp =
      Date.now() +
      ((token as { expires_in?: number }).expires_in ?? 3600) * 1000;
    const response = result("connected");
    response.cookies.set(
      "gmail_connection",
      seal(
        { email, refresh: token.refresh_token, access: token.access_token, exp },
        "account:" + user,
      ),
      { ...getOptions(), maxAge: 60 * 60 * 24 * 30 },
    );
    return response;
  } catch {
    return result("failed");
  }
}
