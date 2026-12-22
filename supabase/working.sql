-- The table behind keeping written working, question notes, daily counts and the last set opened in a student's account.
-- Run it once, in the Supabase dashboard: SQL Editor, New query, paste, Run. It is safe to run again. It does not touch any other table.
--
-- What it gives you
--   * one row for each question a student has written on, and one more (item 'home') for their daily counts and the last set they opened;
--   * row rules, so a logged-in student can read, write and delete ONLY their own rows, and a visitor who is not logged in can do nothing;
--   * limits that hold even if somebody skips the page and talks to the table directly: 4 MB a row, 5,000 rows and 60 MB a student;
--   * rows disappear when the login they belong to is deleted (on delete cascade).
--
-- rev goes up by one with every save. The page only saves over the revision it last saw, so two devices cannot overwrite each other.
--
-- What was checked: tests/sql/check-working-sql.sh runs this file twice on a local PostgreSQL 16 (with a stand-in for Supabase's
-- `auth` schema and its two roles) and tries each of the rules above.

create table if not exists public.user_work (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  item       text        not null,
  body       text        not null default '',
  rev        integer     not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, item),
  constraint user_work_item_size check (char_length(item) between 1 and 100),
  constraint user_work_body_size check (octet_length(body) <= 4000000),
  constraint user_work_rev       check (rev > 0)
);

alter table public.user_work enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_work' and policyname = 'own work: read') then
    create policy "own work: read"   on public.user_work for select to authenticated using ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_work' and policyname = 'own work: add') then
    create policy "own work: add"    on public.user_work for insert to authenticated with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_work' and policyname = 'own work: change') then
    create policy "own work: change" on public.user_work for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_work' and policyname = 'own work: delete') then
    create policy "own work: delete" on public.user_work for delete to authenticated using ((select auth.uid()) = user_id);
  end if;
end $$;

-- The totals for one student. It runs with the student's own permissions, so it only ever counts their own rows.
create or replace function public.user_work_limits()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  other_rows  integer;
  other_bytes bigint;
begin
  select count(*), coalesce(sum(octet_length(body)), 0)
    into other_rows, other_bytes
    from public.user_work
   where user_id = new.user_id and item <> new.item;
  if other_rows >= 5000 or other_bytes + octet_length(new.body) > 60000000 then
    raise exception 'working storage limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;
revoke all on function public.user_work_limits() from public, anon, authenticated;

drop trigger if exists user_work_limits on public.user_work;
create trigger user_work_limits
  before insert or update on public.user_work
  for each row execute function public.user_work_limits();

-- Supabase gives every new table in `public` ALL permissions by default (including TRUNCATE, which row rules do not cover), so everything
-- is taken away first and the four things the page does are granted back.
revoke all on public.user_work from anon, authenticated, public;
grant select, insert, update, delete on public.user_work to authenticated;
