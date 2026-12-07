import { z } from "zod";

export const MAX_PDF_BYTES = 4 * 1024 * 1024;
export const MAX_RESUME_CHARS = 30_000;
export const MAX_PROFILE_ENTRIES = 50;
export const SHORT_PROFILE_TEXT = 250;
export const LONG_PROFILE_TEXT = 2_000;

const shortText = z.string().trim().max(SHORT_PROFILE_TEXT);
const description = z.string().trim().max(LONG_PROFILE_TEXT);
const textList = z.array(shortText).max(MAX_PROFILE_ENTRIES);

export const profileSchema = z.strictObject({
  fullName: shortText,
  headline: shortText,
  education: z
    .array(
      z.strictObject({
        institution: shortText,
        degree: shortText,
        field: shortText,
        startYear: shortText,
        endYear: shortText,
      }),
    )
    .max(MAX_PROFILE_ENTRIES),
  skills: textList,
  experience: z
    .array(
      z.strictObject({
        company: shortText,
        role: shortText,
        description,
        startDate: shortText,
        endDate: shortText,
      }),
    )
    .max(MAX_PROFILE_ENTRIES),
  projects: z
    .array(
      z.strictObject({
        name: shortText,
        description,
        technologies: textList,
      }),
    )
    .max(MAX_PROFILE_ENTRIES),
  achievements: textList,
  interests: textList,
  careerGoals: textList,
});

export const emptyProfile: Profile = {
  fullName: "",
  headline: "",
  education: [],
  skills: [],
  experience: [],
  projects: [],
  achievements: [],
  interests: [],
  careerGoals: [],
};

export const saveProfileSchema = z.strictObject({
  profile: profileSchema,
  resumeText: z.string().trim().min(1).max(MAX_RESUME_CHARS).optional(),
});

export type Profile = z.infer<typeof profileSchema>;
export type ProfileDraft = z.infer<typeof saveProfileSchema>;

export function pdfFileError(file: File) {
  if (
    !/\.pdf$/i.test(file.name) ||
    (file.type &&
      !["application/pdf", "application/octet-stream"].includes(file.type))
  ) {
    return "Choose a PDF resume.";
  }
  if (file.size === 0) return "This PDF is empty. Choose another file.";
  if (file.size > MAX_PDF_BYTES) return "Choose a PDF that is 4 MB or smaller.";
}
