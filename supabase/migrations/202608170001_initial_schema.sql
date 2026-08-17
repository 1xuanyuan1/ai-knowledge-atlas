create extension if not exists pgcrypto;

create table if not exists public.tracks (
  id text primary key check (id in ('agent', 'rag', 'harness')),
  name text not null,
  english_name text not null,
  description text not null,
  color text not null,
  icon text not null,
  order_index integer not null default 0
);

create table if not exists public.knowledge_points (
  id text primary key,
  slug text not null unique,
  track_id text not null references public.tracks(id) on delete cascade,
  title text not null,
  summary text not null,
  difficulty text not null check (difficulty in ('beginner', 'intermediate', 'advanced')),
  tags text[] not null default '{}',
  key_points jsonb not null default '[]'::jsonb,
  source_refs jsonb not null default '[]'::jsonb,
  related_ids text[] not null default '{}',
  article_markdown text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists knowledge_points_track_idx on public.knowledge_points(track_id);
create index if not exists knowledge_points_tags_idx on public.knowledge_points using gin(tags);

create table if not exists public.questions (
  id text primary key,
  track_id text not null references public.tracks(id) on delete cascade,
  kind text not null check (kind in ('choice', 'interview')),
  question_type text check (question_type is null or question_type in ('single', 'multiple', 'boolean')),
  prompt text not null,
  difficulty text not null check (difficulty in ('beginner', 'intermediate', 'advanced')),
  knowledge_point_ids text[] not null default '{}',
  options jsonb not null default '[]'::jsonb,
  correct_option_ids text[] not null default '{}',
  explanation text not null default '',
  reference_answer text,
  key_point_groups jsonb not null default '[]'::jsonb,
  source_ref jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists questions_kind_track_idx on public.questions(kind, track_id);

create table if not exists public.user_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  knowledge_point_id text not null references public.knowledge_points(id) on delete cascade,
  status text not null check (status in ('viewed', 'review', 'mastered')),
  viewed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, knowledge_point_id)
);

create table if not exists public.question_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id text not null references public.questions(id) on delete cascade,
  selected_option_ids text[] not null default '{}',
  written_answer text,
  score integer not null check (score between 0 and 100),
  is_correct boolean not null,
  missing_points text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists question_attempts_user_idx on public.question_attempts(user_id, created_at desc);

create table if not exists public.question_stats (
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id text not null references public.questions(id) on delete cascade,
  attempts integer not null default 0,
  correct_count integer not null default 0,
  best_score integer not null default 0 check (best_score between 0 and 100),
  last_score integer not null default 0 check (last_score between 0 and 100),
  is_wrong boolean not null default false,
  last_answer text,
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table if not exists public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('choice', 'interview')),
  track_id text references public.tracks(id) on delete set null,
  question_count integer not null check (question_count > 0),
  score integer not null check (score between 0 and 100),
  created_at timestamptz not null default now()
);

create index if not exists practice_sessions_user_idx on public.practice_sessions(user_id, created_at desc);

alter table public.tracks enable row level security;
alter table public.knowledge_points enable row level security;
alter table public.questions enable row level security;
alter table public.user_progress enable row level security;
alter table public.question_attempts enable row level security;
alter table public.question_stats enable row level security;
alter table public.practice_sessions enable row level security;

drop policy if exists "Public tracks are readable" on public.tracks;
create policy "Public tracks are readable" on public.tracks for select using (true);
drop policy if exists "Public knowledge is readable" on public.knowledge_points;
create policy "Public knowledge is readable" on public.knowledge_points for select using (true);
drop policy if exists "Public questions are readable" on public.questions;
create policy "Public questions are readable" on public.questions for select using (true);

drop policy if exists "Users manage own progress" on public.user_progress;
create policy "Users manage own progress" on public.user_progress for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own attempts" on public.question_attempts;
create policy "Users manage own attempts" on public.question_attempts for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own stats" on public.question_stats;
create policy "Users manage own stats" on public.question_stats for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own sessions" on public.practice_sessions;
create policy "Users manage own sessions" on public.practice_sessions for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant usage on schema public to anon, authenticated;
grant select on public.tracks, public.knowledge_points, public.questions to anon, authenticated;
grant select, insert, update, delete on public.user_progress, public.question_attempts, public.question_stats, public.practice_sessions to authenticated;
