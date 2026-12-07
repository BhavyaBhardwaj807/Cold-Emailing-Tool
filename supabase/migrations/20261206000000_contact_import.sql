-- Preserve existing contacts and support older email casing and surrounding spaces.
create index if not exists contacts_import_normalized_email_idx
  on public.contacts ((lower(btrim(email))));

create or replace function public.find_import_contact_emails(p_emails text[])
returns setof text
language sql stable
set search_path = ''
as $$
  select distinct lower(btrim(contact.email))
  from public.contacts as contact
  where lower(btrim(contact.email)) = any(p_emails)
$$;

create or replace function public.save_contact_import(
  p_file_name text,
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

  insert into public.import_batches (file_name, total_rows, imported_rows)
  values (p_file_name, p_total_rows, 0)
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
  insert into public.contacts (import_batch_id, name, email, company, role, linkedin_url)
  select batch_id, incoming.name, incoming.email, nullif(incoming.company, ''),
    nullif(incoming.role, ''), nullif(incoming.linkedin_url, '')
  from incoming
  where not exists (
    select 1
    from public.contacts as contact
    where lower(btrim(contact.email)) = incoming.email
  );
  get diagnostics inserted_count = row_count;

  update public.import_batches as batch
  set imported_rows = inserted_count
  where batch.id = batch_id;

  return inserted_count;
end;
$$;

revoke execute on function public.find_import_contact_emails(text[]) from public, anon, authenticated;
revoke execute on function public.save_contact_import(text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.find_import_contact_emails(text[]) to service_role;
grant execute on function public.save_contact_import(text, integer, jsonb) to service_role;
