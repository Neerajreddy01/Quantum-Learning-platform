-- Focused forward migration after manual profiles/saved_circuits reconciliation.
-- Does not modify either existing table, Auth users, or stored progress rows.
-- Apply this file ONCE. Do not rerun the old bootstrap/reconciliation scripts.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create table if not exists public.lesson_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null check (lesson_id in ('measurement','superposition','phase','entanglement')),
  completed_at timestamptz not null default now(),
  source text not null default 'self-reported-lesson-completion'
    check (source = 'self-reported-lesson-completion'),
  primary key (user_id, lesson_id)
);

create table if not exists public.challenge_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  submission_id text not null check (submission_id ~ '^[a-zA-Z0-9-]{1,64}$'),
  challenge_id text not null check (challenge_id ~ '^[a-z0-9-]{1,64}$'),
  score integer not null check (score between 0 and 100),
  target_achieved boolean not null,
  circuit_data jsonb not null check (jsonb_typeof(circuit_data) = 'object' and octet_length(circuit_data::text) <= 65536),
  circuit_digest text not null check (circuit_digest ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, submission_id),
  check (target_achieved = (score = 100))
);

-- IF NOT EXISTS alone would silently accept incompatible manually made tables.
-- Fail atomically on drift instead of replacing them or returning fake progress.
do $$
declare expected record; target regclass;
begin
  for expected in select * from (values
    ('lesson_progress','user_id','uuid'), ('lesson_progress','lesson_id','text'),
    ('lesson_progress','completed_at','timestamp with time zone'), ('lesson_progress','source','text'),
    ('challenge_progress','user_id','uuid'), ('challenge_progress','submission_id','text'),
    ('challenge_progress','challenge_id','text'), ('challenge_progress','score','integer'),
    ('challenge_progress','target_achieved','boolean'), ('challenge_progress','circuit_data','jsonb'),
    ('challenge_progress','circuit_digest','text'), ('challenge_progress','created_at','timestamp with time zone')
  ) as fields(table_name, column_name, data_type)
  loop
    target := to_regclass('public.' || expected.table_name);
    if not exists (select 1 from pg_catalog.pg_attribute a
      where a.attrelid = target and a.attname = expected.column_name
        and a.attnum > 0 and not a.attisdropped and a.attnotnull
        and pg_catalog.format_type(a.atttypid, a.atttypmod) = expected.data_type)
    then raise exception 'Incompatible progress table schema; inspect before migrating'; end if;
  end loop;
  for expected in select * from (values
    ('lesson_progress','lesson_id'), ('challenge_progress','submission_id')
  ) as keys(table_name, record_key)
  loop
    target := to_regclass('public.' || expected.table_name);
    if not exists (select 1 from pg_catalog.pg_constraint c where c.conrelid = target
      and c.contype = 'p' and c.conkey = array[
        (select attnum from pg_catalog.pg_attribute where attrelid = target and attname = 'user_id'),
        (select attnum from pg_catalog.pg_attribute where attrelid = target and attname = expected.record_key)])
    then raise exception 'Incompatible progress primary key; inspect before migrating'; end if;
    if not exists (select 1 from pg_catalog.pg_constraint c where c.conrelid = target
      and c.contype = 'f' and c.convalidated and c.confrelid = 'auth.users'::regclass
      and c.confdeltype = 'c'
      and c.conkey = array[(select attnum from pg_catalog.pg_attribute where attrelid = target and attname = 'user_id')]
      and c.confkey = array[(select attnum from pg_catalog.pg_attribute where attrelid = 'auth.users'::regclass and attname = 'id')])
    then raise exception 'Incompatible progress owner foreign key; inspect before migrating'; end if;
  end loop;
end;
$$;

alter table public.lesson_progress enable row level security;
alter table public.challenge_progress enable row level security;
revoke all on public.lesson_progress, public.challenge_progress from public, anon, authenticated, service_role;
-- Remove column grants too: table-level REVOKE does not revoke those.
revoke all (user_id, lesson_id, completed_at, source) on public.lesson_progress from public, anon, authenticated, service_role;
revoke all (user_id, submission_id, challenge_id, score, target_achieved, circuit_data, circuit_digest, created_at)
  on public.challenge_progress from public, anon, authenticated, service_role;
grant select on public.lesson_progress, public.challenge_progress to authenticated;
grant select, insert on public.lesson_progress, public.challenge_progress to service_role;

-- Restrictive guards also constrain any pre-existing permissive SELECT policy.
-- No existing policy is dropped and no browser write privilege is granted.
create policy qlp_progress_lesson_owner_guard on public.lesson_progress as restrictive
  for select to authenticated using ((select auth.uid()) = user_id);
create policy qlp_progress_lesson_owner_read on public.lesson_progress
  for select to authenticated using ((select auth.uid()) = user_id);
create policy qlp_progress_challenge_owner_guard on public.challenge_progress as restrictive
  for select to authenticated using ((select auth.uid()) = user_id);
create policy qlp_progress_challenge_owner_read on public.challenge_progress
  for select to authenticated using ((select auth.uid()) = user_id);

create index if not exists challenge_progress_owner_created on public.challenge_progress(user_id, created_at desc);

create function public.qlp_progress_attempt_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from auth.users where id = new.user_id for update;
  if exists (select 1 from public.challenge_progress
    where user_id = new.user_id and submission_id = new.submission_id) then return new; end if;
  if (select count(*) from public.challenge_progress where user_id = new.user_id) >= 100
  then raise sqlstate '22023' using message = 'QLP_LIMIT'; end if;
  return new;
end;
$$;
revoke all on function public.qlp_progress_attempt_limit() from public, anon, authenticated;
create trigger qlp_progress_attempt_limit before insert on public.challenge_progress
  for each row execute function public.qlp_progress_attempt_limit();

notify pgrst, 'reload schema';
commit;
