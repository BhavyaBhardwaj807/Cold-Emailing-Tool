import { cookies } from "next/headers";
import { z } from "zod";
import { createProfileSessionClient } from "@/lib/supabase/profile-session";
import {
  checkRequest,
  handleProfileError,
  profileError,
  profileResponse,
  readJson,
} from "@/modules/profile/http";

const credentials = z.object({
  signup: z.boolean().optional(),
  email: z.email().max(254),
  password: z.string().min(1).max(1024),
});

export async function POST(request: Request) {
  try {
    checkRequest(request, "application/json");
    const input = credentials.safeParse(await readJson(request, 8_192));
    if (!input.success)
      return profileError("Enter your email and password.", 400);
    const supabase = await createProfileSessionClient();
    const { signup, email, password } = input.data;
    if (signup) {
      if (password.length < 8)
        return profileError(
          "Use at least eight characters for your password.",
          400,
        );
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error)
        return profileError(
          error.status === 429
            ? "Too many requests. Try again later."
            : "Could not create your account. Check your password or try signing in.",
          400,
        );
      return profileResponse({ signedIn: !!data.session });
    }
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error?.status === 429) {
      return profileError(
        "Too many sign-in attempts. Wait a moment and try again.",
        429,
      );
    }
    if (error && (error.status === undefined || error.status >= 500)) {
      return profileError(
        "Supabase sign-in is temporarily unavailable. Try again.",
        502,
      );
    }
    if (error)
      return profileError(
        "Sign-in failed. Check your email and password.",
        401,
      );
    return profileResponse({ signedIn: true });
  } catch (error) {
    return handleProfileError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    checkRequest(request, "application/json");
    const supabase = await createProfileSessionClient();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) return profileError("Could not sign out. Try again.", 502);
    (await cookies()).delete("gmail_connection");
    return profileResponse({ signedIn: false });
  } catch (error) {
    return handleProfileError(error);
  }
}
