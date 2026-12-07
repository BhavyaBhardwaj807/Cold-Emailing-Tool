import { requireProfileUser } from "@/lib/supabase/profile-session";
import {
  checkRequest,
  handleProfileError,
  profileError,
  profileResponse,
  readJson,
} from "@/modules/profile/http";
import { getProfile, saveProfile } from "@/modules/profile/profile-service";
import { saveProfileSchema } from "@/modules/profile/schema";

export const runtime = "nodejs";

export async function GET() {
  try {
    const userId = await requireProfileUser();
    return profileResponse({ profile: await getProfile(userId) });
  } catch (error) {
    return handleProfileError(error);
  }
}

export async function PUT(request: Request) {
  try {
    checkRequest(request, "application/json");
    const userId = await requireProfileUser();
    const draft = saveProfileSchema.safeParse(
      await readJson(request, 2 * 1024 * 1024),
    );
    if (!draft.success) {
      return profileError(
        "Some profile fields are invalid or too long. Review your entries and try again.",
        400,
      );
    }
    await saveProfile(userId, draft.data);
    return profileResponse({ profile: draft.data.profile });
  } catch (error) {
    return handleProfileError(error);
  }
}
