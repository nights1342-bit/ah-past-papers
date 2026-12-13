-- Notes, version 2: whiteboard notes, imported images and PDFs, and units and categories.
-- Run it once, in the Supabase dashboard: SQL Editor, New query, paste, Run. Run supabase/notes.sql first (it makes the table).
-- It is safe to run again: every statement checks first. It never deletes or rewrites a note. Run it again whenever this file changes in the
-- repository (it brings the limits below up to date): the last run decides the limits.
--
-- What it adds
--   * columns on public.user_notes: kind ('text', 'board' or 'file'), unit, category, and the details of an attached file;
--   * a PRIVATE storage bucket, note-files, for whiteboards (stored as small JSON files) and imported images and PDFs;
--   * row rules on that bucket so a logged-in student can read, add, replace and delete ONLY files inside their own folder (the folder is
--     named after their user id), and a visitor who is not logged in can do nothing;
--   * limits that hold even if somebody skips the page and talks to the table or the bucket directly:
--       - each file at most 25 MB (the bucket refuses bigger ones; Supabase's free plan allows at most 50 MB a file) and only the file types
--         listed below;
--       - each student at most 60 notes with a file and 100 MB of files in total (counted from the sizes written on their rows);
--       - a note's file path must lie in its owner's own folder;
--       - the site's OWNER (an account listed in the table public.note_owners, which starts empty) may keep a file of up to 100 MB and 600 MB
--         in all. The bucket still takes objects of 25 MB at most, so the page sends such a file in parts (the row records the whole size).
--         Nobody can add themselves to that table: it has no access from the API. See "The owner's bigger allowance" below.
--
-- What it does not do (please read)
--   * The 100 MB total is counted from the size the page writes on the row. A person who talks to the bucket directly can upload files
--     without a row, so the per-file limit (25 MB) and the bucket rules are what really bound the bucket; the total is the page's fair-use
--     rule. Supabase's free plan keeps 1 GB of files for the whole project, all students together: if storage space ever matters, the
--     Supabase dashboard (Storage, note-files) shows who uses what, and the two numbers can be lowered here. The owner's 600 MB is a big
--     share of that 1 GB.
--   * Deleting a student's login does NOT delete their files in the bucket (Supabase's Storage keeps them until they are removed through
--     its own API or dashboard; deleting rows from storage.objects with SQL leaves the stored bytes behind, so this file does not do that).
--     The note rows go with the login automatically. See "Files of deleted accounts" in docs/notes-setup.md.
--
-- What was checked: this file was run twice on a local PostgreSQL 16 with a stand-in for Supabase's `auth` and `storage` schemas
-- (tests/sql/check-notes-sql.sh), and the new limits, the row rules for both tables and the "run it again" behaviour were checked there.
-- It has NOT been run on the real Supabase project by this change's author unless the pull request says so.

-- ---------- the owner's bigger allowance ----------
-- The accounts listed here may keep bigger files (limits in user_notes_file_limits below). The table is empty after this file has run: add
-- the owner once, with the one statement in docs/notes-setup.md ("Make an account the owner"), run by hand in the SQL Editor. The user id
-- is deliberately NOT in this file, because this repository is public. Row security is on and there is no policy and no permission for the
-- API roles, so nobody logged in through the site can read the table or add a row to it; only the trigger below (which runs with its
-- owner's rights) and the dashboard can.
create table if not exists public.note_owners (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.note_owners enable row level security;
revoke all on public.note_owners from anon, authenticated, public;

-- ---------- the new columns ----------

alter table public.user_notes add column if not exists kind      text    not null default 'text';
alter table public.user_notes add column if not exists unit      text    null;
alter table public.user_notes add column if not exists category  text    null;
alter table public.user_notes add column if not exists file_path text    null;
alter table public.user_notes add column if not exists file_name text    null;
alter table public.user_notes add column if not exists file_type text    null;
alter table public.user_notes add column if not exists file_size integer null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'user_notes_kind_values' and conrelid = 'public.user_notes'::regclass) then
    alter table public.user_notes add constraint user_notes_kind_values check (kind in ('text', 'board', 'file'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'user_notes_unit_size' and conrelid = 'public.user_notes'::regclass) then
    alter table public.user_notes add constraint user_notes_unit_size check (unit is null or char_length(unit) <= 60);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'user_notes_category_size' and conrelid = 'public.user_notes'::regclass) then
    alter table public.user_notes add constraint user_notes_category_size check (category is null or char_length(category) <= 60);
  end if;
  -- A typed note has no file. A board may have none yet (a blank page). An imported file always has one.
  if not exists (select 1 from pg_constraint where conname = 'user_notes_file_by_kind' and conrelid = 'public.user_notes'::regclass) then
    alter table public.user_notes add constraint user_notes_file_by_kind check (
      (kind = 'text' and file_path is null and file_name is null and file_type is null and file_size is null)
      or (kind = 'board')
      or (kind = 'file' and file_path is not null));
  end if;
  -- The file sits in the student's own folder, and what is said about it is plausible. Dropped and added again on every run so that a change
  -- of the size limit below takes effect (adding it checks the rows already there, which all pass).
  alter table public.user_notes drop constraint if exists user_notes_file_details;
  alter table public.user_notes add constraint user_notes_file_details check (
    (file_path is null and file_name is null and file_type is null and file_size is null)
    or (file_path is not null and file_type is not null and file_size is not null
        and char_length(file_path) <= 200
        and file_path like user_id::text || '/%'
        and file_path not like '%..%'
        and char_length(coalesce(file_name, '')) <= 200
        and file_type in ('image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf', 'application/json')
        and file_size between 0 and 104857600));  -- the owner's limit; user_notes_file_limits holds everybody else to 25 MB (26214400)
end $$;

-- ---------- limits on how many files and how much ----------
-- Runs when a note is added or changed. The student's other notes are counted, so changing a note that already holds a file is always
-- allowed as long as it does not grow past the totals. Limits: one file 25 MB (26214400) and 100 MB (104857600) in all, or for an account
-- listed in public.note_owners 100 MB (104857600) and 600 MB (629145600). SECURITY DEFINER so that it can read note_owners, which the
-- logged-in roles cannot; it only ever looks at the rows of new.user_id, and a student can only write rows with their own user id.

create or replace function public.user_notes_file_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  other_files integer;
  other_bytes bigint;
  is_owner boolean;
begin
  if new.file_path is null then
    return new;
  end if;
  is_owner := exists (select 1 from public.note_owners where user_id = new.user_id);
  if coalesce(new.file_size, 0) > (case when is_owner then 104857600 else 26214400 end) then
    raise exception 'file is bigger than this account may keep' using errcode = '54000';
  end if;
  select count(*), coalesce(sum(file_size), 0)
    into other_files, other_bytes
    from public.user_notes
   where user_id = new.user_id and note_id <> new.note_id and file_path is not null;
  if other_files >= 60 then
    raise exception 'file note limit reached' using errcode = '54000';
  end if;
  if other_bytes + coalesce(new.file_size, 0) > (case when is_owner then 629145600 else 104857600 end) then
    raise exception 'file storage limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;
-- Not callable from the API (it is a trigger function, and the permission to run it directly is taken away too).
revoke all on function public.user_notes_file_limits() from public, anon, authenticated;

drop trigger if exists user_notes_file_limits on public.user_notes;
create trigger user_notes_file_limits
  before insert or update on public.user_notes
  for each row execute function public.user_notes_file_limits();

-- The table's permissions are unchanged by this file: logged-in students can select, insert, update and delete (row rules limit them to
-- their own rows), and nobody else can do anything. Repeating the revoke makes sure no extra default permission came back with the new
-- columns (Supabase's defaults give new objects wide permissions).
revoke all on public.user_notes from anon, authenticated, public;
grant select, insert, update, delete on public.user_notes to authenticated;

-- ---------- the private bucket for files ----------
-- public = false: nothing in it can be fetched without a logged-in student's token. The bucket itself refuses files over 25 MB and
-- any type that is not in the list (whiteboards are saved as application/json).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('note-files', 'note-files', false, 26214400,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf', 'application/json'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Row rules on the files. (storage.foldername(name))[1] is the first folder in the file's path, which is the student's user id.
-- (select auth.uid()) is worked out once per query instead of once per row.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'own note files: read') then
    create policy "own note files: read" on storage.objects for select to authenticated
      using (bucket_id = 'note-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'own note files: add') then
    create policy "own note files: add" on storage.objects for insert to authenticated
      with check (bucket_id = 'note-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'own note files: change') then
    create policy "own note files: change" on storage.objects for update to authenticated
      using (bucket_id = 'note-files' and (storage.foldername(name))[1] = (select auth.uid())::text)
      with check (bucket_id = 'note-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'own note files: delete') then
    create policy "own note files: delete" on storage.objects for delete to authenticated
      using (bucket_id = 'note-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
  end if;
end $$;
-- Supabase's Storage already gives the `authenticated` role the table permissions it needs on storage.objects, and the row rules above
-- are what limit them. They are deliberately not revoked here: the Storage service depends on them.
