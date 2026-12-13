#!/usr/bin/env bash
# Runs supabase/notes.sql and supabase/notes-v2.sql on a throwaway local PostgreSQL (16 or newer) and checks the rules they set up.
# It uses a small stand-in for Supabase's `auth` and `storage` schemas (below), NOT the real Supabase, so it proves the SQL and the rules
# behave as described, not that the real Supabase service accepts the files the page uploads.
#
#   bash tests/sql/check-notes-sql.sh
#
# Needs the PostgreSQL server programs (initdb, pg_ctl, psql). When run as root it runs the server as the `postgres` user.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
bin="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
[ -n "$bin" ] || { echo "PostgreSQL server programs not found (looked in /usr/lib/postgresql/*/bin)"; exit 2; }
work="$(mktemp -d)"
port=54329
run_as() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$work"
cleanup() { run_as "$bin/pg_ctl" -D "$work/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$work"; }
trap cleanup EXIT

run_as "$bin/initdb" -D "$work/data" -A trust -U postgres >/dev/null
run_as "$bin/pg_ctl" -D "$work/data" -o "-p $port -k $work -c listen_addresses=''" -l "$work/log" -w start >/dev/null
q() { psql -h "$work" -p $port -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X "$@"; }

q <<'SQL'
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text not null, public boolean not null default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text, metadata jsonb);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language plpgsql as $$
declare parts text[]; begin parts := string_to_array(name, '/'); return parts[1:array_length(parts, 1) - 1]; end $$;
grant usage on schema auth, storage, public to anon, authenticated;
grant all on storage.objects, storage.buckets to authenticated; -- what Supabase's Storage gives by default
-- the default Supabase gives every new table in public (this is why the notes files revoke it again)
alter default privileges in schema public grant all on tables to anon, authenticated;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'), ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d');
SQL

C=00000000-0000-0000-0000-00000000000c
echo "== run notes.sql, then notes-v2.sql, then both again"
q -f "$here/supabase/notes.sql"
# The version of notes-v2.sql that was run on the real project first (5 MB files, 50 MB in all), when git still has it: the current file has to
# upgrade it, and a file note written under the old limits has to survive the upgrade.
old_v2="$(git -C "$here" show 3733d18:supabase/notes-v2.sql 2>/dev/null || true)"
if [ -n "$old_v2" ]; then
  echo "== upgrade: the earlier notes-v2.sql first, a file note under its limits, then the current file"
  q <<<"$old_v2"
  q -c "insert into public.user_notes (user_id, note_id, kind, file_path, file_name, file_type, file_size) values ('$C', 'kept1', 'file', '$C/kept1-1.pdf', 'a.pdf', 'application/pdf', 4000000);"
else
  echo "(the earlier notes-v2.sql is not in this checkout, so the upgrade from it is not checked)"
fi
q -f "$here/supabase/notes-v2.sql"; q -f "$here/supabase/notes.sql"; q -f "$here/supabase/notes-v2.sql"
q -tA -c "select 'policies on user_notes: ' || count(*) from pg_policies where tablename = 'user_notes'; select 'policies on storage.objects: ' || count(*) from pg_policies where tablename = 'objects'; select 'buckets: ' || count(*) from storage.buckets;"

A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
pass=0; fail=0
# check "name" <expect: ok|error:<text>|<exact output>> <user or anon> "sql"
check() {
  local name="$1" expect="$2" who="$3" sql="$4" out rc
  local setup="set role authenticated; set request.jwt.claim.sub = '$who';"
  [ "$who" = anon ] && setup="set role anon;"
  out="$(q -tA -c "$setup $sql" 2>&1)" && rc=0 || rc=$?
  case "$expect" in
    ok)      [ $rc -eq 0 ] && { pass=$((pass+1)); echo "ok   $name"; } || { fail=$((fail+1)); echo "FAIL $name: expected success, got: $out"; } ;;
    error:*) if [ $rc -ne 0 ] && grep -qiF "${expect#error:}" <<<"$out"; then pass=$((pass+1)); echo "ok   $name"; else fail=$((fail+1)); echo "FAIL $name: expected an error containing '${expect#error:}', got rc=$rc: $out"; fi ;;
    *)       if [ $rc -eq 0 ] && [ "$(tail -1 <<<"$out")" = "$expect" ]; then pass=$((pass+1)); echo "ok   $name"; else fail=$((fail+1)); echo "FAIL $name: expected '$expect', got rc=$rc: $out"; fi ;;
  esac
}
ins() { echo "insert into public.user_notes (user_id, note_id, title, kind, file_path, file_name, file_type, file_size) values ('$1', '$2', 't', '$3', $4, $5, $6, $7);"; }

# --- the old page's shape of row still works, and so does the new one
check "a note written the old way (no new columns) is accepted" ok $A "insert into public.user_notes (user_id, note_id, title, body, subject) values ('$A', 'old1', 'x', 'y', 'maths');"
check "that note reads back as a typed note with no file" "text|" $A "select kind || '|' || coalesce(file_path, '') from public.user_notes where note_id = 'old1';"
check "a typed note with a unit and a category" ok $A "insert into public.user_notes (user_id, note_id, unit, category) values ('$A', 't1', 'Calculus', 'Formulae');"
check "a blank whiteboard (no file yet) is accepted" ok $A "$(ins $A b0 board null null null null)"
check "a whiteboard with its file in the student's own folder" ok $A "$(ins $A b1 board "'$A/b1-1.json'" "'whiteboard.json'" "'application/json'" 1200)"
check "an imported PDF" ok $A "$(ins $A f1 file "'$A/f1-1.pdf'" "'notes.pdf'" "'application/pdf'" 4000000)"
check "re-saving the same note with the upsert the page uses" ok $A "insert into public.user_notes (user_id, note_id, title, kind, file_path, file_name, file_type, file_size) values ('$A', 'b1', 'again', 'board', '$A/b1-2.json', 'whiteboard.json', 'application/json', 1300) on conflict (user_id, note_id) do update set title = excluded.title, file_path = excluded.file_path, file_size = excluded.file_size;"
if [ -n "$old_v2" ]; then
  check "a file note written under the old limits survived the upgrade" "1" $C "select count(*) from public.user_notes where note_id = 'kept1' and file_size = 4000000;"
fi
# --- what the table refuses
check "a typed note cannot carry a file" error:user_notes_file_by_kind $A "$(ins $A bad1 text "'$A/bad1-1.pdf'" "'a.pdf'" "'application/pdf'" 10)"
check "an imported file note must have a file" error:user_notes_file_by_kind $A "$(ins $A bad2 file null null null null)"
check "a file path in somebody else's folder is refused" error:user_notes_file_details $A "$(ins $A bad3 file "'$B/bad3-1.pdf'" "'a.pdf'" "'application/pdf'" 10)"
check "a path with .. in it is refused" error:user_notes_file_details $A "$(ins $A bad4 file "'$A/../x.pdf'" "'a.pdf'" "'application/pdf'" 10)"
check "a file type that is not on the list is refused" error:user_notes_file_details $A "$(ins $A bad5 file "'$A/bad5-1.exe'" "'a.exe'" "'application/x-msdownload'" 10)"
check "a file over 25 MB is refused" error:"file is bigger" $A "$(ins $A bad6 file "'$A/bad6-1.pdf'" "'a.pdf'" "'application/pdf'" 26214401)"
check "an unknown kind is refused" error:"check constraint" $A "insert into public.user_notes (user_id, note_id, kind) values ('$A', 'bad7', 'video');"
check "a unit longer than 60 characters is refused" error:user_notes_unit_size $A "insert into public.user_notes (user_id, note_id, unit) values ('$A', 'bad8', '$(printf 'x%.0s' $(seq 1 61))');"
# --- the totals: 100 MB of files and 60 notes with files
check "a file of exactly 25 MB is accepted (this was refused above 5 MB before)" ok $A "$(ins $A big1 file "'$A/big1-1.pdf'" "'a.pdf'" "'application/pdf'" 26214400)"
check "total file size: two more files of 25 MB fit (82.6 million bytes of 104.9)" ok $A "$(for i in 2 3; do ins $A big$i file "'$A/big$i-1.pdf'" "'a.pdf'" "'application/pdf'" 26214400; done)"
check "total file size: a 20 MB file still fits (102.6 million of 104.9)" ok $A "$(ins $A big4 file "'$A/big4-1.pdf'" "'a.pdf'" "'application/pdf'" 20000000)"
check "total file size: a fourth 25 MB file goes over 100 MB and is refused" error:"file storage limit" $A "$(ins $A big5 file "'$A/big5-1.pdf'" "'a.pdf'" "'application/pdf'" 26214400)"
check "changing a note that already holds a file never counts it twice" ok $A "update public.user_notes set title = 'renamed' where note_id = 'big1';"
check "the other student has their own allowance" ok $B "$(ins $B f1 file "'$B/f1-1.pdf'" "'a.pdf'" "'application/pdf'" 26214400)"
check "60 notes with files: fill up to 60 with tiny files" ok $B "insert into public.user_notes (user_id, note_id, kind, file_path, file_type, file_size) select '$B', 'tiny' || g, 'file', '$B/tiny' || g || '-1.pdf', 'application/pdf', 10 from generate_series(1, 59) g;"
check "the 61st note with a file is refused" error:"file note limit" $B "$(ins $B tiny60 file "'$B/tiny60-1.pdf'" "'a.pdf'" "'application/pdf'" 10)"
check "typed notes are still allowed at the file limit" ok $B "insert into public.user_notes (user_id, note_id, title) values ('$B', 'typed-at-limit', 'x');"
# --- the owner's bigger allowance: 100 MB a file and 600 MB in all (the account is listed by hand, like the real project)
D=00000000-0000-0000-0000-00000000000d
if [ "$(q -tA -c "select count(*) from public.note_owners;")" = 0 ]; then pass=$((pass+1)); echo "ok   nobody is an owner until they are listed: the table is empty"; else fail=$((fail+1)); echo "FAIL the owners table should start empty"; fi
q -c "insert into public.note_owners values ('$D');"
# the file is run once more with the owner listed: running it again must not touch the list
q -f "$here/supabase/notes-v2.sql" 2>&1 | grep -v NOTICE || true
if [ "$(q -tA -c "select count(*) from public.note_owners;")" = 1 ]; then pass=$((pass+1)); echo "ok   running notes-v2.sql again keeps the list of owners"; else fail=$((fail+1)); echo "FAIL running notes-v2.sql again changed the list of owners"; fi
check "a logged-in student cannot read the owners table" error:"permission denied" $A "select count(*) from public.note_owners;"
check "a logged-in student cannot add themselves as an owner" error:"permission denied" $A "insert into public.note_owners values ('$A');"
check "a logged-in student cannot call the limits function" error:"permission denied" $A "select public.user_notes_file_limits();"
check "a student who is not an owner is still refused a 70 MB file" error:"file is bigger" $C "$(ins $C notowner file "'$C/notowner-1x3.pdf'" "'a.pdf'" "'application/pdf'" 73400320)"
check "the owner may keep a 70 MB file" ok $D "$(ins $D o1 file "'$D/o1-1x3.pdf'" "'a.pdf'" "'application/pdf'" 73400320)"
check "the owner may keep a file of exactly 100 MB" ok $D "$(ins $D o2 file "'$D/o2-1x5.pdf'" "'a.pdf'" "'application/pdf'" 104857600)"
check "the owner is refused a file over 100 MB (the trigger says so first; the table's own 100 MB check is a second line)" error:"file is bigger" $D "$(ins $D o3 file "'$D/o3-1x5.pdf'" "'a.pdf'" "'application/pdf'" 104857601)"
check "the owner's total: 170 MB so far, three more files of 100 MB fit (470 of 600 MB)" ok $D "$(for i in 4 5 6; do ins $D o$i file "'$D/o$i-1x5.pdf'" "'a.pdf'" "'application/pdf'" 104857600; done)"
check "the owner's total: another 100 MB file fits (570 of 600 MB)" ok $D "$(ins $D o7 file "'$D/o7-1x5.pdf'" "'a.pdf'" "'application/pdf'" 104857600)"
check "the owner's total: a 30 MB file makes exactly 600 MB, which fits" ok $D "$(ins $D o8 file "'$D/o8-1x2.pdf'" "'a.pdf'" "'application/pdf'" 31457280)"
check "the owner's total: one byte more is refused" error:"file storage limit" $D "$(ins $D o9 file "'$D/o9-1.pdf'" "'a.pdf'" "'application/pdf'" 1)"
check "a student who is not an owner still has an ordinary allowance" ok $C "$(ins $C notowner2 file "'$C/notowner2-1.pdf'" "'a.pdf'" "'application/pdf'" 10)"
check "the 100 MB student limit did not change for other students (A is still at 100 MB: another 25 MB is refused)" error:"file storage limit" $A "$(ins $A stillfull file "'$A/stillfull-1.pdf'" "'a.pdf'" "'application/pdf'" 26214400)"
# --- who can see what (row rules and permissions)
check "student B sees only their own rows" "61" $B "select count(*) from public.user_notes;"
check "student B cannot change A's note (0 rows changed)" "0" $B "with u as (update public.user_notes set title = 'hacked' where note_id = 'old1' returning 1) select count(*) from u;"
check "student B cannot delete A's note (0 rows changed)" "0" $B "with d as (delete from public.user_notes where note_id = 'old1' returning 1) select count(*) from d;"
check "student B cannot write a row in A's name" error:"row-level security" $B "insert into public.user_notes (user_id, note_id) values ('$A', 'forged');"
check "a visitor who is not logged in cannot read" error:"permission denied" anon "select count(*) from public.user_notes;"
check "a logged-in student cannot truncate the table" error:"permission denied" $A "truncate public.user_notes;"
check "logged-in students hold exactly select, insert, update and delete on the table (no truncate, references or trigger)" "t|t|t|t|f|f|f" $A "select concat_ws('|', has_table_privilege('authenticated','public.user_notes','SELECT'), has_table_privilege('authenticated','public.user_notes','INSERT'), has_table_privilege('authenticated','public.user_notes','UPDATE'), has_table_privilege('authenticated','public.user_notes','DELETE'), has_table_privilege('authenticated','public.user_notes','TRUNCATE'), has_table_privilege('authenticated','public.user_notes','REFERENCES'), has_table_privilege('authenticated','public.user_notes','TRIGGER'));"
check "a visitor who is not logged in holds no permission on the table" "f" anon "select has_table_privilege('anon','public.user_notes','SELECT') or has_table_privilege('anon','public.user_notes','INSERT');"
# --- the bucket
check "the bucket is private, 25 MB, with a short list of types" "false|26214400|6" $A "select public || '|' || file_size_limit || '|' || array_length(allowed_mime_types, 1) from storage.buckets where id = 'note-files';" 
check "a student can add a file in their own folder" ok $A "insert into storage.objects (bucket_id, name) values ('note-files', '$A/x-1.pdf');"
check "a student cannot add a file in somebody else's folder" error:"row-level security" $A "insert into storage.objects (bucket_id, name) values ('note-files', '$B/x-1.pdf');"
check "a student cannot add a file to another bucket through these rules" error:"row-level security" $A "insert into storage.objects (bucket_id, name) values ('other', '$A/x-1.pdf');"
check "a student reads only their own files" "1" $A "select count(*) from storage.objects where bucket_id = 'note-files';"
check "another student sees none of them" "0" $B "select count(*) from storage.objects where bucket_id = 'note-files' and name like '$A/%';"
check "a student cannot delete another's file (0 rows)" "0" $B "with d as (delete from storage.objects where name like '$A/%' returning 1) select count(*) from d;"
check "a student can delete their own file" "1" $A "with d as (delete from storage.objects where name = '$A/x-1.pdf' returning 1) select count(*) from d;"
check "a visitor who is not logged in cannot add a file" error:"permission denied" anon "insert into storage.objects (bucket_id, name) values ('note-files', '$A/y-1.pdf');"
# --- the account goes, the notes go
q -c "delete from auth.users where id = '$B';"
q -tA -c "select 'rows left for the deleted student: ' || count(*) from public.user_notes where user_id = '$B';"

echo
echo "$pass checks passed, $fail failed"
[ "$fail" -eq 0 ]
