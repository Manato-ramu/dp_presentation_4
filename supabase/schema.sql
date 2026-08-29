create table if not exists public.ranking_entries (
  id uuid primary key default gen_random_uuid(),
  nickname text not null check (char_length(nickname) between 1 and 30),
  points numeric(10, 1) not null,
  mbti text not null check (mbti ~ '^[FD][SP][RA][NM]$'),
  created_at timestamptz not null default now()
);

create index if not exists ranking_entries_points_idx
  on public.ranking_entries (points desc, created_at asc);

alter table public.ranking_entries enable row level security;

grant usage on schema public to service_role;

grant select, insert, update, delete
on table public.ranking_entries
to service_role;

grant usage, select
on all sequences in schema public
to service_role;