create table if not exists public.learning_stages (
  id text primary key,
  track_id text not null references public.tracks(id) on delete cascade,
  title text not null,
  intro text not null,
  description text not null,
  objectives jsonb not null default '[]'::jsonb,
  order_index integer not null check (order_index > 0),
  quiz_question_count integer not null default 3 check (quiz_question_count >= 3),
  pass_percentage integer not null default 60 check (pass_percentage between 1 and 100),
  estimated_minutes integer not null default 0 check (estimated_minutes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (track_id, order_index)
);

alter table public.knowledge_points add column if not exists short_title text;
alter table public.knowledge_points add column if not exists stage_id text references public.learning_stages(id) on delete restrict;
alter table public.knowledge_points add column if not exists order_index integer;
alter table public.knowledge_points add column if not exists prerequisite_ids text[] not null default '{}';
alter table public.user_progress add column if not exists completed_at timestamptz;

create index if not exists knowledge_points_curriculum_idx on public.knowledge_points(track_id, order_index);
create index if not exists knowledge_points_stage_idx on public.knowledge_points(stage_id, order_index);

update public.user_progress
set completed_at = coalesce(completed_at, updated_at, viewed_at)
where status in ('review', 'mastered') and completed_at is null;

create table if not exists public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scope_type text not null check (scope_type in ('stage', 'track')),
  stage_id text references public.learning_stages(id) on delete cascade,
  track_id text not null references public.tracks(id) on delete cascade,
  question_ids text[] not null default '{}',
  score integer not null check (score between 0 and 100),
  passed boolean not null,
  created_at timestamptz not null default now(),
  check (
    (scope_type = 'stage' and stage_id is not null)
    or (scope_type = 'track' and stage_id is null)
  )
);

create index if not exists assessment_attempts_user_idx
  on public.assessment_attempts(user_id, created_at desc);
create index if not exists assessment_attempts_scope_idx
  on public.assessment_attempts(user_id, scope_type, stage_id, track_id, score desc);

alter table public.learning_stages enable row level security;
alter table public.assessment_attempts enable row level security;

drop policy if exists "Public stages are readable" on public.learning_stages;
create policy "Public stages are readable" on public.learning_stages for select using (true);
drop policy if exists "Users manage own assessment attempts" on public.assessment_attempts;
create policy "Users manage own assessment attempts" on public.assessment_attempts for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.complete_knowledge_point(p_knowledge_point_id text)
returns public.user_progress
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  target_point public.knowledge_points%rowtype;
  target_stage public.learning_stages%rowtype;
  previous_stage_id text;
  missing_prerequisites integer;
  result_row public.user_progress%rowtype;
begin
  if current_user_id is null then
    raise exception '必须先登录才能完成课程';
  end if;

  select * into target_point from public.knowledge_points where id = p_knowledge_point_id;
  if not found or target_point.stage_id is null then
    raise exception '知识点不存在或尚未配置课程';
  end if;

  select * into target_stage from public.learning_stages where id = target_point.stage_id;

  select count(*) into missing_prerequisites
  from unnest(target_point.prerequisite_ids) prerequisite_id
  where not exists (
    select 1 from public.user_progress progress
    where progress.user_id = current_user_id
      and progress.knowledge_point_id = prerequisite_id
      and progress.completed_at is not null
  );
  if missing_prerequisites > 0 then
    raise exception '请先完成前置课程';
  end if;

  select id into previous_stage_id
  from public.learning_stages
  where track_id = target_stage.track_id and order_index = target_stage.order_index - 1;

  if previous_stage_id is not null and not exists (
    select 1 from public.assessment_attempts attempt
    where attempt.user_id = current_user_id
      and attempt.scope_type = 'stage'
      and attempt.stage_id = previous_stage_id
      and attempt.passed
  ) then
    raise exception '请先通过上一阶段小测';
  end if;

  insert into public.user_progress (
    user_id, knowledge_point_id, status, viewed_at, completed_at, updated_at
  ) values (
    current_user_id, p_knowledge_point_id, 'mastered', now(), now(), now()
  )
  on conflict (user_id, knowledge_point_id) do update set
    status = 'mastered',
    completed_at = coalesce(public.user_progress.completed_at, excluded.completed_at),
    updated_at = now()
  returning * into result_row;

  return result_row;
end;
$$;

grant select on public.learning_stages to anon, authenticated;
grant select, insert, update, delete on public.assessment_attempts to authenticated;
grant execute on function public.complete_knowledge_point(text) to authenticated;
