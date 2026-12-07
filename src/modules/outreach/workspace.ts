import "server-only";
import { unstable_cache } from "next/cache";
import { enabled, connection } from "@/lib/gmail";
import { requireProfileUser } from "@/lib/supabase/profile-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getProfile } from "@/modules/profile/profile-service";
import { prepareMatch } from "./match";

// ---------------------------------------------------------------------------
// Public reference data — cached with a 5-minute TTL and invalidated on demand
// via revalidateTag("startups") / revalidateTag("founders").
// Never contains user-specific rows.
// ---------------------------------------------------------------------------

/** Cache tag used for all startup/founder reference data. */
export const STARTUPS_CACHE_TAG = "startups";
export const FOUNDERS_CACHE_TAG = "founders";

/** Fetches the shared startup directory, cached for 5 minutes. */
export const getStartups = unstable_cache(
  async () => {
    const db = createSupabaseServerClient();
    const rows: Record<string, string>[] = [];
    for (;;) {
      const { data } = await db
        .from("startups")
        .select("*")
        .order("id")
        .range(rows.length, rows.length + 999)
        .throwOnError();
      rows.push(...data);
      if (data.length < 1000) return rows;
    }
  },
  ["startups"],
  { tags: [STARTUPS_CACHE_TAG], revalidate: 300 },
);

/** Fetches founders + their emails, cached for 5 minutes. */
export const getFoundersAndEmails = unstable_cache(
  async () => {
    const db = createSupabaseServerClient();
    const founders: Record<string, string>[] = [];
    const emails: Record<string, string>[] = [];
    // Fetch both tables in parallel within the cached function
    await Promise.all([
      (async () => {
        for (;;) {
          const { data } = await db
            .from("founders")
            .select("*")
            .order("id")
            .range(founders.length, founders.length + 999)
            .throwOnError();
          founders.push(...data);
          if (data.length < 1000) break;
        }
      })(),
      (async () => {
        for (;;) {
          const { data } = await db
            .from("founder_emails")
            .select("*")
            .order("id")
            .range(emails.length, emails.length + 999)
            .throwOnError();
          emails.push(...data);
          if (data.length < 1000) break;
        }
      })(),
    ]);
    return { founders, emails };
  },
  ["founders"],
  { tags: [FOUNDERS_CACHE_TAG], revalidate: 300 },
);

// ---------------------------------------------------------------------------
// Private per-user data fetchers (never cached across users)
// ---------------------------------------------------------------------------

/** Page size for the paginated people list on the dashboard. */
export const PEOPLE_PAGE_SIZE = 25;

async function readPrivate(
  db: ReturnType<typeof createSupabaseServerClient>,
  table: string,
  user_id: string,
  owner: boolean,
) {
  const rows: Record<string, string>[] = [];
  for (;;) {
    const q = db.from(table).select("*").order("id");
    if (table === "contacts" || table === "import_batches") {
      if (owner) q.or("user_id.eq." + user_id + ",user_id.is.null");
      else q.eq("user_id", user_id);
    }
    q.range(rows.length, rows.length + 499);
    const { data } = await q.throwOnError();
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}

// ---------------------------------------------------------------------------
// workspace() — main loader called by every dashboard server component
// ---------------------------------------------------------------------------

export async function workspace() {
  const user_id = await requireProfileUser();
  const owner = user_id === process.env.OUTREACH_OWNER_ID;
  const db = createSupabaseServerClient();

  // Public cached data + private per-user data in parallel
  const [
    startups,
    { founders, emails },
    profile,
    contacts,
    drafts,
    events,
    batches,
    gmailItems,
    account,
  ] = await Promise.all([
    getStartups(),
    getFoundersAndEmails(),
    getProfile(user_id),
    readPrivate(db, "contacts", user_id, owner),
    // Drafts: private, full fetch (usually small)
    db
      .from("email_drafts")
      .select("*")
      .eq("user_id", user_id)
      .order("id")
      .throwOnError()
      .then((r) => r.data as Record<string, string>[]),
    // Events: most-recent 500, private
    db
      .from("outreach_events")
      .select("*")
      .eq("user_id", user_id)
      .order("created_at", { ascending: false })
      .limit(500)
      .throwOnError()
      .then((r) => r.data as Record<string, string>[]),
    readPrivate(db, "import_batches", user_id, owner),
    enabled
      ? db
          .from("gmail_items")
          .select("*")
          .eq("user_id", user_id)
          .order("created_at", { ascending: false })
          .limit(500)
          .throwOnError()
          .then((r) => r.data as Record<string, string>[])
      : [],
    connection(user_id),
  ]);

  // Filter founders to public-only for non-owners
  const visibleFounders = owner
    ? founders
    : founders.filter((f) => f.directory_public === "true");

  for (const item of gmailItems)
    events.push({
      id: item.id,
      contact_id: item.person_id,
      event_type: item.status,
      created_at: item.created_at,
      recipient: item.recipient,
      mailbox: item.mailbox,
    });
  events.sort((a, b) => b.created_at.localeCompare(a.created_at));

  const byCompany = new Map(startups.map((c) => [c.id, c]));
  const byDraft = new Map(drafts.map((d) => [d.contact_id || d.founder_id, d]));
  const history = new Map<string, typeof events>();
  for (const event of events) {
    const id = event.contact_id || event.founder_id;
    const list = history.get(id) ?? [];
    list.push(event);
    history.set(id, list);
  }
  const score = prepareMatch(profile ?? {});
  const people = [...visibleFounders, ...contacts]
    .map((row) => {
      const company = byCompany.get(row.startup_id);
      const key = visibleFounders.includes(row) ? "founder_id" : "contact_id";
      const facts = {
        name: row.name,
        role: row.role,
        company: company?.name || row.company,
        product: company?.description,
        industry: company?.industry,
        background: row.background,
      };
      return {
        id: row.id,
        key,
        facts,
        company,
        row,
        emails: emails.filter((e) => e.founder_id === row.id),
        draft: byDraft.get(row.id),
        history: history.get(row.id) ?? [],
        ...score(Object.values(facts).join(" ")),
      };
    })
    .sort((a, b) => b.score - a.score);
  return {
    batches: batches.sort((a, b) =>
      (b.created_at || "").localeCompare(a.created_at || ""),
    ),
    mailbox: account?.email || "",
    gmailConfigured: enabled,
    owner,
    people,
    profile,
    events,
    drafts,
    user_id,
    db,
    contacts,
  };
}
