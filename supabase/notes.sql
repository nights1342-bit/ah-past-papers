-- The table behind the Notes tab. Run it once, in the Supabase dashboard: SQL Editor, New query, paste, Run.
-- It is safe to run again: every statement checks first.
--
-- What it gives you
--   * one row per note, owned by one student (user_id);
--   * row rules, so a logged-in student can read, write and delete ONLY their own rows, and a visitor who is not logged in can do nothing;
--   * size limits that hold even if somebody skips the page and talks to the table directly;
--   * rows disappear when the login they belong to is deleted (on delete cascade). That covers "delete my account" as long as that
--     function deletes the login itself, which is what it exists to do; see "Check that it works" in docs/accounts-setup.md.
--
-- What was checked: this file was run twice on a local PostgreSQL 16 (with a stand-in for Supabase's `auth` schema and its two
-- roles), and the row rules, size limits, the 1,000-note cap, the "insert or update" the page uses, and the delete-with-account
-- cascade behaved as described above. It was then run on the real Supabase project, where a check showed that Supabase's default
-- permissions had left TRUNCATE, REFERENCES and TRIGGER on the table for logged-in users; the revoke line below now takes them away.

create table if not exists public.user_notes (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  note_id    text        not null,
  title      text        not null default '',
  body       text        not null default '',
  subject    text        null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, note_id),
  constraint user_notes_note_id_size check (char_length(note_id) between 1 and 64),
  -- the page stops at 120 and 50,000 characters; these are looser on purpose, as a backstop rather than the rule
  constraint user_notes_title_size   check (char_length(title) <= 240),
  constraint user_notes_body_size    check (char_length(body) <= 100000),
  constraint user_notes_subject_size check (subject is null or char_length(subject) <= 32)
);

alter table public.user_notes enable row level security;

-- (select auth.uid()) rather than auth.uid(): Postgres works it out once per query instead of once per row.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_notes' and policyname = 'own notes: read') then
    create policy "own notes: read"   on public.user_notes for select to authenticated using ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_notes' and policyname = 'own notes: add') then
    create policy "own notes: add"    on public.user_notes for insert to authenticated with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_notes' and policyname = 'own notes: change') then
    create policy "own notes: change" on public.user_notes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_notes' and policyname = 'own notes: delete') then
    create policy "own notes: delete" on public.user_notes for delete to authenticated using ((select auth.uid()) = user_id);
  end if;
end $$;

-- Table-level permission: logged-in students only, and only the four things the page does. The row rules above then narrow it to
-- their own rows. Supabase gives every new table in `public` ALL permissions for anon and authenticated by default (including
-- TRUNCATE, which row rules do not cover), so everything is taken away first and the four are granted back.
revoke all on public.user_notes from anon, authenticated, public;
grant select, insert, update, delete on public.user_notes to authenticated;

-- One student cannot fill the database: at most 1,000 notes each (the page's own limit is 500). Changing a note that already
-- exists is always allowed, because the page saves with "insert, or update if it exists" and that passes through this check too.
create or replace function public.user_notes_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.user_notes where user_id = new.user_id) >= 1000
     and not exists (select 1 from public.user_notes where user_id = new.user_id and note_id = new.note_id) then
    raise exception 'note limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

drop trigger if exists user_notes_cap on public.user_notes;
create trigger user_notes_cap
  before insert on public.user_notes
  for each row execute function public.user_notes_cap();
