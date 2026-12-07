begin;
create table if not exists public.gmail_items (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 person_id uuid not null,
 mailbox text not null,
 recipient text not null,
 status text not null check(status in ('Gmail draft','Sending','Sent','Failed','Replied','Check Gmail')),
 draft_id text,
 message_id text,
 thread_id text,
 created_at timestamptz not null default now()
);
create unique index if not exists gmail_one_draft on public.gmail_items(user_id,mailbox,person_id) where status='Gmail draft';
create unique index if not exists gmail_one_send on public.gmail_items(user_id,recipient) where status='Sending';
create index if not exists gmail_history on public.gmail_items(user_id,created_at desc);
alter table public.gmail_items enable row level security;
revoke all on public.gmail_items from public,anon,authenticated;
grant select,insert,update,delete on public.gmail_items to service_role;
commit;
