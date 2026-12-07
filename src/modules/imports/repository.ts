import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Contact } from "./validation";

const existingEmailsSchema = z.array(z.string());

export async function findExistingEmails(userId: string, emails: string[]) {
  const matches = new Set<string>();
  if (emails.length === 0) return matches;
  const supabase = createSupabaseServerClient();
  // Keep each RPC response under the default PostgREST row limit.
  for (let index = 0; index < emails.length; index += 500) {
    const { data, error } = await supabase.rpc("find_my_contact_emails", {
      p_user: userId,
      p_legacy: userId === process.env.OUTREACH_OWNER_ID,
      p_emails: emails.slice(index, index + 500),
    });
    if (error) throw error;
    for (const email of existingEmailsSchema.parse(data)) matches.add(email);
  }
  return matches;
}

export async function saveImport(
  userId: string,
  fileName: string,
  total: number,
  contacts: Contact[],
) {
  const { data, error } = await createSupabaseServerClient().rpc(
    "save_my_contact_import",
    {
      p_user: userId,
      p_legacy: userId === process.env.OUTREACH_OWNER_ID,
      p_file_name: fileName,
      p_total_rows: total,
      p_contacts: contacts,
    },
  );
  if (error) throw error;
  return z.int().min(0).max(contacts.length).parse(data);
}
