import { requireProfileUser } from "@/lib/supabase/profile-session";
import {
  checkRequest,
  handleProfileError,
  profileResponse,
  readBody,
} from "@/modules/profile/http";
import { extractPdfText } from "@/modules/profile/pdf-parser";
import { extractProfile } from "@/modules/profile/profile-service";
import { MAX_PDF_BYTES } from "@/modules/profile/schema";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    checkRequest(request, "application/pdf");
    await requireProfileUser();
    const bytes = await readBody(request, MAX_PDF_BYTES);
    const resumeText = await extractPdfText(bytes);
    const profile = await extractProfile(resumeText);
    return profileResponse({ profile, resumeText });
  } catch (error) {
    return handleProfileError(error);
  }
}
