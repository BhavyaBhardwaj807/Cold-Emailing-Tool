import { z } from "zod";
import {
  contactFields,
  type ContactField,
  type Mapping,
  type SpreadsheetRow,
} from "./contract";

const aliases: Record<ContactField, string[]> = {
  name: [
    "name",
    "full name",
    "contact name",
    "founder name",
    "founder full name",
    "founder",
    "person name",
  ],
  email: [
    "email",
    "email address",
    "e-mail",
    "work email",
    "business email",
    "contact email",
    "founder email",
    "professional email",
  ],
  company: [
    "company",
    "company name",
    "startup",
    "startup name",
    "organization",
    "organisation",
    "employer",
    "business",
  ],
  role: ["role", "title", "job title", "job role", "position", "designation"],
  linkedin: [
    "linkedin",
    "linkedin url",
    "linkedin profile",
    "linkedin profile url",
    "linkedin link",
  ],
  website: [
    "website",
    "website url",
    "company website",
    "company url",
    "web site",
    "domain",
    "site url",
  ],
};

function normalizeHeader(header: string) {
  return header.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function suggestMapping(headers: string[]): Mapping {
  const normalized = headers.map(normalizeHeader);
  const mapping: Mapping = {};
  for (const field of Object.keys(contactFields) as ContactField[]) {
    for (const alias of aliases[field]) {
      const index = normalized.indexOf(normalizeHeader(alias));
      if (index !== -1 && !Object.values(mapping).includes(index)) {
        mapping[field] = index;
        break;
      }
    }
  }
  return mapping;
}

const column = z.int().nonnegative();
const mappingSchema = z.strictObject({
  name: column,
  email: column,
  company: column.optional(),
  role: column.optional(),
  linkedin: column.optional(),
  website: column.optional(),
});

export function parseMapping(value: unknown, columnCount: number) {
  const result = mappingSchema.safeParse(value);
  if (!result.success) return null;
  const columns = Object.values(result.data).filter(
    (value) => value !== undefined,
  );
  return columns.every((index) => index < columnCount) &&
    new Set(columns).size === columns.length
    ? result.data
    : null;
}

function isLinkedInUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      !url.port &&
      (url.hostname === "linkedin.com" ||
        url.hostname.endsWith(".linkedin.com"))
    );
  } catch {
    return false;
  }
}

const contactSchema = z.object({
  name: z
    .string()
    .min(1, "Name is required.")
    .max(255, "Name exceeds 255 characters."),
  email: z
    .string()
    .min(1, "Email is required.")
    .max(254, "Email exceeds 254 characters.")
    .pipe(z.email("Enter a valid email address.")),
  company: z.string().max(255, "Company exceeds 255 characters."),
  role: z.string().max(255, "Role exceeds 255 characters."),
  linkedin_url: z
    .string()
    .max(2048, "LinkedIn URL exceeds 2,048 characters.")
    .refine(
      (value) => !value || isLinkedInUrl(value),
      "Enter a valid LinkedIn URL starting with https:// or http://.",
    ),
});

export type Contact = z.infer<typeof contactSchema>;

export function validateRow(row: SpreadsheetRow, mapping: Mapping) {
  const read = (field: ContactField) =>
    (row.cells[mapping[field] ?? -1] ?? "").trim();
  return contactSchema.safeParse({
    name: read("name"),
    email: read("email").toLowerCase(),
    company: read("company"),
    role: read("role"),
    linkedin_url: read("linkedin"),
  });
}
