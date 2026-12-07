import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { ProfileError } from "@/modules/profile/http";

export async function createProfileSessionClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new ProfileError(
      "Profile sign-in is unavailable. Check the Supabase configuration.",
      503,
    );
  }

  const store = await cookies();
  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (values) => {
        for (const { name, value, options } of values) {
          store.set(name, value, options);
        }
      },
    },
  });
}

export async function requireProfileUser() {
  const supabase = await createProfileSessionClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && (error.status === undefined || error.status >= 500)) {
    throw new ProfileError(
      "Supabase sign-in is temporarily unavailable. Try again.",
      502,
    );
  }
  if (!data.user || error) {
    throw new ProfileError("Sign in to access your profile.", 401);
  }
  return data.user.id;
}
