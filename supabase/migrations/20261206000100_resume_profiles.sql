-- The existing profile primary key is independent of Supabase Auth users.
alter table public.user_profiles
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

-- Preserve preexisting rows. Assign ownership to those rows only when verified.
create unique index if not exists user_profiles_user_id_uidx
  on public.user_profiles (user_id);

alter table public.user_profiles enable row level security;

create policy user_profiles_authenticated_owner
  on public.user_profiles as restrictive for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy user_profiles_anonymous_block
  on public.user_profiles as restrictive for all to anon
  using (false) with check (false);
