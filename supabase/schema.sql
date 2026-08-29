create table if not exists public.ranking_entries (
  id uuid primary key default gen_random_uuid(),
  nickname text not null check (char_length(nickname) between 1 and 30),
  points numeric(10, 1) not null,
  mbti text not null check (mbti ~ '^[FD][SP][RA][NM]$'),
  created_at timestamptz not null default now()
);

create table if not exists public.team_results (
  id uuid primary key default gen_random_uuid(),
  team_name text not null check (char_length(team_name) between 1 and 30),
  points numeric(10, 1) not null,
  created_at timestamptz not null default now()
);

create index if not exists ranking_entries_points_idx
  on public.ranking_entries (points desc, created_at asc);

create index if not exists team_results_points_idx
  on public.team_results (team_name asc, created_at asc);

alter table public.ranking_entries enable row level security;
alter table public.team_results enable row level security;

grant usage on schema public to service_role;

grant select, insert, update, delete
on table public.ranking_entries
to service_role;

grant select, insert, update, delete
on table public.team_results
to service_role;

grant usage, select
on all sequences in schema public
to service_role;

create table if not exists public.episodes (
  id uuid primary key default gen_random_uuid(),
  nickname text not null check (char_length(nickname) between 1 and 30),
  team_name text not null default '無所属' check (char_length(team_name) between 0 and 30),
  content text not null check (char_length(content) between 1 and 300),
  dp_value numeric(10, 1) not null default 0,
  mood_tag text not null default 'ドパガキ',
  created_at timestamptz not null default now(),
  likes_count integer not null default 0
);

create table if not exists public.episode_likes (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (episode_id)
);

create index if not exists episodes_created_at_idx
  on public.episodes (created_at desc);

create index if not exists episode_likes_episode_id_idx
  on public.episode_likes (episode_id asc);

alter table public.episodes enable row level security;
alter table public.episode_likes enable row level security;

grant select, insert, update, delete
on table public.episodes
to service_role;

grant select, insert, update, delete
on table public.episode_likes
to service_role;