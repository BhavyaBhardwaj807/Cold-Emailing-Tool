-- Performance indexes for pagination, filtering and sorting
-- These match the query patterns in workspace.ts and personal-database.tsx

begin;

-- contacts: filtered by user_id (all queries), sorted by name+id (personal DB),
-- and searched by name/email/company/role with ilike
create index if not exists contacts_user_name on public.contacts(user_id, name, id);
create index if not exists contacts_user_email on public.contacts(user_id, email);
create index if not exists contacts_user_company on public.contacts(user_id, company);
create index if not exists contacts_user_role on public.contacts(user_id, role);

-- outreach_events: filtered by user_id, sorted by created_at desc (most recent first)
create index if not exists outreach_events_user_time
  on public.outreach_events(user_id, created_at desc);

-- email_drafts: filtered by user_id
create index if not exists email_drafts_user on public.email_drafts(user_id);

-- gmail_items: filtered by user_id+mailbox+person_id (target match),
-- sorted by created_at desc for history
create index if not exists gmail_items_user_time
  on public.gmail_items(user_id, created_at desc);

-- founders: sorted by id for pagination; filtered by directory_public for non-owners
create index if not exists founders_public on public.founders(directory_public, id)
  where directory_public = true;

-- import_batches: filtered and sorted by user_id + created_at
create index if not exists import_batches_user_time
  on public.import_batches(user_id, created_at desc);

commit;
