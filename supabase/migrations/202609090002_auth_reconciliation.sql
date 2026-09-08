-- Auth reconciliation migration
-- Safe: does not drop tables or remove existing data

begin;

-- Enable required extension if missing
create extension if not exists "pgcrypto";

commit;
-- Reconcile existing profiles table

begin;

alter table public.profiles
    add column if not exists display_name text,
    add column if not exists updated_at timestamptz default now();

alter table public.profiles
    alter column created_at set default now();

update public.profiles
set updated_at = now()
where updated_at is null;

commit;
-- Reconcile existing saved_circuits table

begin;

alter table public.saved_circuits
    add column if not exists title text,
    add column if not exists description text,
    add column if not exists version integer default 1,
    add column if not exists updated_at timestamptz default now();

alter table public.saved_circuits
    alter column created_at set default now();

update public.saved_circuits
set
    title = coalesce(title, name),
    version = coalesce(version, 1),
    updated_at = now()
where
    title is null
    or version is null
    or updated_at is null;

commit;
-- Reconcile RLS policies

begin;

-- Ensure RLS enabled
alter table public.profiles enable row level security;
alter table public.saved_circuits enable row level security;


-- Profiles policies

drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;


create policy "Users can view own profile"
on public.profiles
for select
using (auth.uid() = id);


create policy "Users can update own profile"
on public.profiles
for update
using (auth.uid() = id);


create policy "Users can insert own profile"
on public.profiles
for insert
with check (auth.uid() = id);



-- Saved circuits policies

drop policy if exists "Users can view own circuits" on public.saved_circuits;
drop policy if exists "Users can insert own circuits" on public.saved_circuits;
drop policy if exists "Users can update own circuits" on public.saved_circuits;
drop policy if exists "Users can delete own circuits" on public.saved_circuits;


create policy "Users can view own circuits"
on public.saved_circuits
for select
using (auth.uid() = user_id);


create policy "Users can insert own circuits"
on public.saved_circuits
for insert
with check (auth.uid() = user_id);


create policy "Users can update own circuits"
on public.saved_circuits
for update
using (auth.uid() = user_id);


create policy "Users can delete own circuits"
on public.saved_circuits
for delete
using (auth.uid() = user_id);


commit;
-- Automatically create profile after signup

begin;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (
    id,
    username,
    avatar_url
  )
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', 'user'),
    null
  )
  on conflict (id) do nothing;

  return new;
end;
$$;


drop trigger if exists on_auth_user_created
on auth.users;


create trigger on_auth_user_created
after insert on auth.users
for each row
execute procedure public.handle_new_user();


commit;
begin;

create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


drop trigger if exists update_profiles_updated_at
on public.profiles;

create trigger update_profiles_updated_at
before update on public.profiles
for each row
execute procedure public.update_updated_at_column();


drop trigger if exists update_saved_circuits_updated_at
on public.saved_circuits;

create trigger update_saved_circuits_updated_at
before update on public.saved_circuits
for each row
execute procedure public.update_updated_at_column();


commit;
