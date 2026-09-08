-- Personal data only. No changes to circuits, simulations or grading mathematics.
begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.saved_circuits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  -- The existing canonical SimulationRequest, validated by FastAPI, not a new DSL.
  circuit_data jsonb not null check (jsonb_typeof(circuit_data) = 'object' and octet_length(circuit_data::text) <= 65536),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index saved_circuits_owner_updated on public.saved_circuits(user_id, updated_at desc, id);

create table public.lesson_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null check (lesson_id in ('measurement','superposition','phase','entanglement')),
  completed_at timestamptz not null default now(),
  source text not null default 'self-reported-lesson-completion' check (source = 'self-reported-lesson-completion'),
  primary key (user_id, lesson_id)
);

-- One immutable, server-regraded attempt per submission. No client scores.
create table public.challenge_progress (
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
create index challenge_progress_owner_created on public.challenge_progress(user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.saved_circuits enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.challenge_progress enable row level security;

-- Browser and user-token reads are isolated by RLS. All writes must pass through
-- the authenticated FastAPI API and its canonical validation/regrading. In
-- particular, never grant authenticated INSERT on challenge_progress.
revoke all on public.profiles, public.saved_circuits, public.lesson_progress, public.challenge_progress from anon, authenticated, service_role;
grant select on public.profiles, public.saved_circuits, public.lesson_progress, public.challenge_progress to authenticated;
grant select, insert, update, delete on public.profiles, public.saved_circuits to service_role;
grant select, insert on public.lesson_progress, public.challenge_progress to service_role;
create policy profiles_read_own on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy circuits_read_own on public.saved_circuits for select to authenticated using ((select auth.uid()) = user_id);
create policy lessons_read_own on public.lesson_progress for select to authenticated using ((select auth.uid()) = user_id);
create policy challenges_read_own on public.challenge_progress for select to authenticated using ((select auth.uid()) = user_id);

create function public.qlp_touch_record() returns trigger language plpgsql set search_path = '' as $$
begin
  new.created_at := old.created_at;
  new.updated_at := clock_timestamp();
  if tg_table_name = 'saved_circuits' then
    new.user_id := old.user_id;
    new.id := old.id;
    new.version := old.version + 1;
  else
    new.id := old.id;
  end if;
  return new;
end;
$$;
revoke all on function public.qlp_touch_record() from public, anon, authenticated;
create trigger profiles_updated before update on public.profiles for each row execute function public.qlp_touch_record();
create trigger circuits_updated before update on public.saved_circuits for each row execute function public.qlp_touch_record();

-- Lock the owning auth row, making limits race-safe across processes. Retries of
-- an existing ID are allowed through to ON CONFLICT without consuming capacity.
create function public.qlp_storage_limit() returns trigger language plpgsql security definer set search_path = '' as $$
declare total integer;
begin
  perform 1 from auth.users where id = new.user_id for update;
  if tg_table_name = 'saved_circuits' then
    if exists(select 1 from public.saved_circuits where id = new.id) then return new; end if;
    select count(*) into total from public.saved_circuits where user_id = new.user_id;
  else
    if exists(select 1 from public.challenge_progress where user_id = new.user_id and submission_id = new.submission_id) then return new; end if;
    select count(*) into total from public.challenge_progress where user_id = new.user_id;
  end if;
  if total >= 100 then raise sqlstate '22023' using message = 'QLP_LIMIT'; end if;
  return new;
end;
$$;
revoke all on function public.qlp_storage_limit() from public, anon, authenticated;
create trigger circuits_limit before insert on public.saved_circuits for each row execute function public.qlp_storage_limit();
create trigger challenges_limit before insert on public.challenge_progress for each row execute function public.qlp_storage_limit();

commit;
