-- MarimoBlog Auth profile records. Apply manually after reviewing; this file is not auto-applied.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 1 and 80),
  username text not null check (username ~ '^[a-z0-9_]{3,24}$'),
  date_of_birth date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(username));

alter table public.profiles enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create or replace function public.handle_new_marimoblog_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_name text;
  profile_username text;
  profile_dob date;
begin
  profile_name := nullif(trim(new.raw_user_meta_data ->> 'full_name'), '');
  profile_username := lower(nullif(trim(new.raw_user_meta_data ->> 'username'), ''));
  if profile_name is null or profile_username is null then
    return new;
  end if;
  if new.raw_user_meta_data ->> 'date_of_birth' is not null
     and trim(new.raw_user_meta_data ->> 'date_of_birth') <> '' then
    profile_dob := (new.raw_user_meta_data ->> 'date_of_birth')::date;
  end if;
  insert into public.profiles (id, full_name, username, date_of_birth)
  values (new.id, profile_name, profile_username, profile_dob);
  return new;
end;
$$;

revoke all on function public.handle_new_marimoblog_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_marimoblog on auth.users;
create trigger on_auth_user_created_marimoblog
  after insert on auth.users
  for each row execute procedure public.handle_new_marimoblog_user();

grant select, update on public.profiles to authenticated;
