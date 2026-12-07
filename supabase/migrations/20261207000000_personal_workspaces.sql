begin;
alter table public.import_batches add column if not exists created_at timestamptz;
alter table public.import_batches alter column created_at set default now();
-- Unassigned legacy contacts remain accessible only to the configured owner.
alter table public.contacts add column if not exists user_id uuid references auth.users on delete cascade;
alter table public.import_batches add column if not exists user_id uuid references auth.users on delete cascade;
create index if not exists contacts_by_user_email on public.contacts(user_id,lower(btrim(email)));
alter table public.startups add column if not exists directory_public boolean not null default false;
alter table public.founders add column if not exists directory_public boolean not null default false;
alter table public.founder_emails add column if not exists directory_public boolean not null default false;
-- Only the seeded directory is initially shared. Email records stay private by default.
update public.startups set directory_public=true where source_url in (
  'https://www.ycombinator.com/companies/adalat-ai',
  'https://www.ycombinator.com/companies/kailash-labs',
  'https://www.ycombinator.com/companies/waybill',
  'https://www.ycombinator.com/companies/result',
  'https://www.ycombinator.com/companies/lab0',
  'https://www.ycombinator.com/companies/cardboard',
  'https://www.ycombinator.com/companies/ramain',
  'https://www.ycombinator.com/companies/ressl-ai',
  'https://www.ycombinator.com/companies/bolna-ai',
  'https://www.ycombinator.com/companies/frekil',
  'https://www.ycombinator.com/companies/optifye-ai',
  'https://www.ycombinator.com/companies/paasa',
  'https://www.ycombinator.com/companies/rowboat-labs',
  'https://www.ycombinator.com/companies/surebright',
  'https://www.ycombinator.com/companies/xpay',
  'https://www.ycombinator.com/companies/yenmo',
  'https://www.ycombinator.com/companies/infinity',
  'https://www.ycombinator.com/companies/heysol',
  'https://www.ycombinator.com/companies/clickpe',
  'https://www.ycombinator.com/companies/floworks',
  'https://www.ycombinator.com/companies/shortloop',
  'https://www.ycombinator.com/companies/superkalam',
  'https://www.ycombinator.com/companies/retape',
  'https://www.ycombinator.com/companies/drdroid',
  'https://www.ycombinator.com/companies/gullak-money',
  'https://www.ycombinator.com/companies/coupl',
  'https://www.ycombinator.com/companies/craze',
  'https://www.ycombinator.com/companies/primevault',
  'https://www.ycombinator.com/companies/algotest',
  'https://www.ycombinator.com/companies/slidely-ai'
);
update public.founders f set directory_public=true from public.startups s
where s.id=f.startup_id and s.directory_public and f.source_url=s.source_url;
create or replace function public.find_my_contact_emails(p_user uuid, p_legacy boolean, p_emails text[])
returns setof text
language sql stable
set search_path = ''
as $$
  select distinct lower(btrim(contact.email))
  from public.contacts as contact
  where (contact.user_id = p_user or (p_legacy and contact.user_id is null)) and lower(btrim(contact.email)) = any(p_emails)
$$;

create or replace function public.save_my_contact_import(
  p_user uuid, p_legacy boolean, p_file_name text,
  p_total_rows integer,
  p_contacts jsonb
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  batch_id public.import_batches.id%type;
  inserted_count integer;
begin
  -- Serialize imports and wait for any current contact writes before deduplicating.
  lock table public.contacts in share row exclusive mode;

  insert into public.import_batches (user_id, file_name, total_rows, imported_rows)
  values (p_user, p_file_name, p_total_rows, 0)
  returning id into batch_id;

  with incoming as (
    select distinct on (lower(btrim(item.email)))
      item.name, lower(btrim(item.email)) as email, item.company, item.role, item.linkedin_url
    from rows from (
      jsonb_to_recordset(p_contacts) as (
        name text, email text, company text, role text, linkedin_url text
      )
    ) with ordinality as item(name, email, company, role, linkedin_url, source_order)
    order by lower(btrim(item.email)), item.source_order
  )
  insert into public.contacts (user_id, import_batch_id, name, email, company, role, linkedin_url)
  select p_user, batch_id, incoming.name, incoming.email, nullif(incoming.company, ''),
    nullif(incoming.role, ''), nullif(incoming.linkedin_url, '')
  from incoming
  where not exists (
    select 1
    from public.contacts as contact
    where (contact.user_id = p_user or (p_legacy and contact.user_id is null)) and lower(btrim(contact.email)) = incoming.email
  );
  get diagnostics inserted_count = row_count;

  update public.import_batches as batch
  set imported_rows = inserted_count
  where batch.id = batch_id;

  return inserted_count;
end;
$$;

revoke execute on function public.find_my_contact_emails(uuid, boolean, text[]) from public, anon, authenticated;
revoke execute on function public.save_my_contact_import(uuid, boolean, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.find_my_contact_emails(uuid, boolean, text[]) to service_role;
grant execute on function public.save_my_contact_import(uuid, boolean, text, integer, jsonb) to service_role;

commit;
